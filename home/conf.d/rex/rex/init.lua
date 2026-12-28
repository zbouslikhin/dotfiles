-- Modal keys: Ctrl+p for panes, Ctrl+t for tabs, Ctrl+n to resize, Ctrl+s to scroll, Ctrl+o for
-- sessions. herdr has the same keys on Linux (herdr/mode.ts).

local TERMINAL = "com.superlogical.terminal"

-- While one of these is in front, our Ctrl and Alt keys go to it instead.
local AUTOLOCK = { "vim", "git", "fzf", "zoxide", "atuin", "herdr" }

-- Except these, which work in Neovim too.
local OVER_VIM = { ["ctrl+t"] = true, ["ctrl+p"] = true }

-- The panes locked with Ctrl+g, by block ID. Per pane, because Rex shows no sign of a lock: a stray
-- Ctrl+g (Claude's key for its editor) must not switch our keys off everywhere.
local locked = {}

local function passes_through(ctx, key)
  if locked[ctx.block_id] then
    return true
  end
  local process = rex.block.call(TERMINAL, "process", { block_id = ctx.block_id })
  if not process or not process.child then
    return false -- not a terminal, or its program has ended and the pane was kept open
  end
  if not process.foreground then
    return true -- a pipeline whose first program is done, such as `ls | fzf`
  end
  local name = process.foreground.name or ""
  for _, program in ipairs(AUTOLOCK) do
    if name:find(program, 1, true) then
      return not (program == "vim" and OVER_VIM[key])
    end
  end
  return false
end

-- Bind a key that autolock and Ctrl+g can switch off, to a Lua function.
local function bind(key, run)
  rex.bind(key, function(ctx)
    if passes_through(ctx, key) then
      return false
    end
    run(ctx)
    return true
  end)
end

-- The same for one of the app's actions. Only an action may start those, not a key's function,
-- and an action can't decline a key, so this one types the key into the terminal itself.
rex.action({
  name = "unless_locked",
  title = "Run an Action Unless Locked",
  args = { key = "string", action = "string", args = "object?" },
  run = function(ctx, args)
    if passes_through(ctx, args.key) then
      -- Ctrl+letter is the letter's low five bits; Alt+letter is Escape, then the letter.
      local modifier, letter = args.key:match("^(%a+)%+(%a)$")
      local data = modifier == "ctrl" and string.char(letter:byte() % 32) or "\27" .. letter
      rex.block.call(TERMINAL, "write", { block_id = ctx.block_id, data = data })
    else
      rex.client.queue(args.action, args.args or {})
    end
  end,
})

local function bind_action(key, action, args)
  rex.bind(key, "unless_locked", { key = key, action = action, args = args })
end

-- Move focus; at the left or right edge go to the tab beside it.
local function navigate(session_id, direction)
  local view = assert(rex.session.view({ session_id = session_id }))
  local tab, before
  for index, window in ipairs(view.windows) do
    if window.window_id == view.active_window_id then
      tab, before = index, window.focused_block_id
    end
  end
  rex.session.focus_direction({ session_id = session_id, direction = direction })
  local after = assert(rex.session.view({ session_id = session_id })).windows[tab].focused_block_id
  local step = ({ left = -1, right = 1 })[direction]
  if after == before and step then
    local target = view.windows[(tab - 1 + step) % #view.windows + 1]
    rex.session.focus_window({ session_id = session_id, window_id = target.window_id })
  end
end

-- `rex do navigate direction=left`: for Neovim, when it is at the edge of its own splits.
rex.action({
  name = "navigate",
  title = "Focus Pane or Tab",
  args = { direction = "string" },
  run = function(ctx, args)
    navigate(ctx.session_id, args.direction)
  end,
})

-- Run an action, then leave the mode.
rex.action({
  name = "then_normal",
  title = "Run an Action and Leave the Mode",
  args = { action = "string", args = "object?" },
  run = function(_, args)
    rex.client.queue(args.action, args.args or {})
    rex.client.queue("client.mode.exit_all")
  end,
})

local function once(key, action, args)
  rex.bind(key, "then_normal", { action = action, args = args })
end

local function current_folder(ctx)
  local process = rex.block.call(TERMINAL, "process", { block_id = ctx.block_id })
  return process and process.foreground and process.foreground.cwd or nil -- nil is the home folder
end

-- A terminal in `cwd`. `input` is typed into its shell, so quitting that program leaves the shell.
local function terminal(cwd, input)
  return rex.layout.block({ flavor = TERMINAL .. ".shell", options = { cwd = cwd, initial_input = input } })
end

-- Only a key press can have come from a mode; `rex do` may have no app to ask.
local function leave_mode(ctx)
  if ctx.origin == "key" then
    rex.client.queue("client.mode.exit_all")
  end
end

rex.action({
  name = "dev",
  title = "New Dev Tab: Neovim, Claude and a Shell",
  run = function(ctx)
    local cwd = current_folder(ctx)
    assert(rex.session.new_window({
      session_id = ctx.session_id,
      window_label = cwd and cwd:match("([^/]+)/*$") or "dev",
      layout = rex.layout.horizontal(
        0.6,
        terminal(cwd, "nvim\n"),
        rex.layout.vertical(0.65, terminal(cwd, "claude\n"), terminal(cwd))
      ),
    }))
    leave_mode(ctx)
  end,
})

rex.action({
  name = "lazygit",
  title = "Lazygit Over This Pane's Folder",
  run = function(ctx)
    assert(rex.session.new_layer({
      session_id = ctx.session_id,
      bounds = { 0.05, 0.05, 0.9, 0.9 },
      focus = true,
      layout = rex.layout.block({
        flavor = TERMINAL .. ".shell",
        options = { cwd = current_folder(ctx), command = { "lazygit" } },
      }),
    }))
    leave_mode(ctx)
  end,
})

local DIRECTIONS = { h = "left", j = "down", k = "up", l = "right" }

-- Without a mode
for key, direction in pairs(DIRECTIONS) do
  local function go(ctx)
    navigate(ctx.session_id, direction)
  end
  bind("ctrl+" .. key, go)
  bind("alt+" .. key, go)
end
bind_action("alt+n", "pane.split.auto")
bind_action("alt+f", "pane.new_floating")
bind_action("alt+i", "client.tab.move", { direction = "backward" })
bind_action("alt+o", "client.tab.move", { direction = "forward" })
rex.bind("ctrl+g", function(ctx)
  locked[ctx.block_id] = not locked[ctx.block_id] or nil
  return true
end)

-- Modes: the key that enters one also leaves it, and so do Escape and Enter.
local MODES = { pane = "ctrl+p", tab = "ctrl+t", resize = "ctrl+n", scroll = "ctrl+s", session = "ctrl+o" }
for mode, key in pairs(MODES) do
  rex.mode(mode, { exclusive = true })
  bind_action(key, "client.mode.enter", { name = mode })
  rex.bind(mode .. "/" .. key, "client.mode.exit_all")
  rex.bind(mode .. "/enter", "client.mode.exit_all")
end

for key, direction in pairs(DIRECTIONS) do
  rex.bind("pane/" .. key, "pane.focus", { direction = direction })
  rex.bind("resize/" .. key, "pane.resize", { direction = direction })
end
once("pane/n", "pane.split.auto")
once("pane/r", "pane.split", { direction = "right" })
once("pane/d", "pane.split", { direction = "down" })
once("pane/x", "pane.close")
once("pane/f", "pane.zoom")
once("pane/w", "pane.new_floating")
once("pane/e", "pane.float")
once("pane/c", "pane.rename")
rex.bind("pane/g", "lazygit")

rex.bind("tab/h", "client.tab.previous")
rex.bind("tab/l", "client.tab.next")
once("tab/n", "client.tab.new")
once("tab/x", "client.tab.close")
once("tab/r", "client.tab.rename")
once("tab/b", "pane.move_to_new_tab")
rex.bind("tab/d", "dev")
for index = 1, 9 do
  once("tab/" .. index, "client.tab.goto", { index = index })
end

rex.bind("resize/=", "pane.balance")

rex.bind("scroll/j", "client.scroll.lines", { count = 1 })
rex.bind("scroll/k", "client.scroll.lines", { count = -1 })
rex.bind("scroll/d", "client.scroll.pages", { count = 0.5 })
rex.bind("scroll/u", "client.scroll.pages", { count = -0.5 })
once("scroll/s", "client.find.open")
once("scroll/v", "pane.copy_mode.enter")

once("session/w", "session.switch")
once("session/n", "session.new")
once("session/r", "session.rename")

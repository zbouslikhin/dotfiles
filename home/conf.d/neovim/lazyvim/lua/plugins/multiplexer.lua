-- Ctrl+h/j/k/l across Neovim splits and the panes of Rex (macOS), zellij or herdr (Linux). In none,
-- LazyVim's own keys move between splits.
local leave
if vim.env.HERDR_ENV then -- first: herdr may run inside a zellij or Rex pane
  local script = vim.fn.expand("~/.config/mise/conf.d/herdr/navigate.ts")
  leave = function(direction)
    return { "bun", script, direction, "--leave" }
  end
elseif vim.env.ZELLIJ then
  leave = function(direction)
    local sideways = direction == "left" or direction == "right"
    return { "zellij", "action", sideways and "move-focus-or-tab" or "move-focus", direction }
  end
elseif vim.env.REX_BLOCK then
  leave = function(direction)
    return { "rex", "do", "navigate", "direction=" .. direction, "-s", vim.env.REX_BLOCK }
  end
else
  return {}
end

local function navigate(key, direction)
  return function()
    local before = vim.api.nvim_get_current_win()
    vim.cmd.wincmd(key)
    if vim.api.nvim_get_current_win() == before then
      vim.system(leave(direction))
    end
  end
end

return {
  {
    "LazyVim/LazyVim",
    keys = {
      { "<C-h>", navigate("h", "left"), desc = "Go Left (Split or Pane)" },
      { "<C-j>", navigate("j", "down"), desc = "Go Down (Split or Pane)" },
      { "<C-k>", navigate("k", "up"), desc = "Go Up (Split or Pane)" },
      { "<C-l>", navigate("l", "right"), desc = "Go Right (Split or Pane)" },
    },
  },
}

-- Keymaps are automatically loaded on the VeryLazy event
-- Default keymaps that are always set: https://github.com/LazyVim/LazyVim/blob/main/lua/lazyvim/config/keymaps.lua
-- Add any additional keymaps here

-- No lazygit inside Neovim: Rex and herdr open it over any pane (Ctrl+p g). LazyVim only sets these
-- when lazygit is installed, hence the pcall.
for _, key in ipairs({ "<leader>gg", "<leader>gG" }) do
  pcall(vim.keymap.del, "n", key)
end

local nvGroup = vim.api.nvim_create_augroup("nv", {})
vim.api.nvim_create_autocmd("LspAttach", {
  group = nvGroup,
  callback = function(event)
    local opts = { buffer = event.buf }

    -- vim.keymap.set("n", "gd", vim.lsp.buf.definition, opts)
    -- vim.keymap.set("n", "gy", vim.lsp.buf.type_definition, opts)
    --
    -- vim.keymap.set("n", "gr", "<cmd>Telescope lsp_references<cr>", opts)
    -- vim.keymap.set("n", "gs", "<cmd>Telescope grep_string<cr>", opts)
    -- vim.keymap.set("n", "gD", "<cmd>Telescope diagnostics<cr>", opts)
    --
    -- vim.keymap.set("n", "<leader>rn", vim.lsp.buf.rename, opts)
    -- vim.keymap.set("n", "<leader>ca", vim.lsp.buf.code_action, opts)
  end,
})

-- The file under the cursor in CodeDiff's file list, or the one its old version (left side) belongs to.
-- Without a line: the list has none, and the old version's no longer match. nil anywhere else.
local function codediff_path()
  if vim.bo.filetype == "codediff-explorer" then
    -- `get_panel_view` is not public API, so a CodeDiff update may break this.
    local ok, path = pcall(function()
      local tab = vim.api.nvim_get_current_tabpage()
      local data = require("codediff.ui.lifecycle").get_panel_view(tab).tree:get_node().data
      local entry = assert(data.path or data.dir_path) -- a heading has neither
      return vim.fs.joinpath(require("codediff").get_session(tab).git_root, entry)
    end)
    return ok and path or nil
  end
  local name = vim.api.nvim_buf_get_name(0)
  if vim.startswith(name, "codediff://") then
    local url = require("codediff").parse_url(name)
    return url and vim.fs.joinpath(url.git_root, url.path)
  end
end

-- Copy where the cursor or selection is as `@path#L12` or `@path#L12-20`, which Claude Code reads as a
-- file reference. The path is relative to Neovim's working directory.
vim.keymap.set({ "n", "x" }, "<leader>yf", function()
  local reference
  local reviewed = codediff_path()
  if reviewed then
    reference = "@" .. vim.fn.fnamemodify(reviewed, ":.")
  elseif vim.bo.buftype == "" and vim.api.nvim_buf_get_name(0) ~= "" then
    local first, last = vim.fn.line("v"), vim.fn.line(".")
    if first > last then
      first, last = last, first
    end
    reference = ("@%s#L%d"):format(vim.fn.expand("%:."), first)
    if last > first then
      reference = ("%s-%d"):format(reference, last)
    end
  else
    return vim.notify("No file here to copy", vim.log.levels.WARN)
  end
  vim.fn.setreg("+", reference)
  vim.notify("Copied " .. reference)
end, { desc = "Copy file reference for an agent" })

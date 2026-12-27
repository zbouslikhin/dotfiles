-- Every uncommitted change side by side, with a file list: for reviewing what an agent did.
return {
  "esmuellert/codediff.nvim",
  cmd = "CodeDiff",
  keys = {
    { "<leader>gv", "<cmd>CodeDiff<cr>", desc = "Review all changes (CodeDiff)" },
  },
  opts = {
    explorer = { view_mode = "tree" },
  },
}

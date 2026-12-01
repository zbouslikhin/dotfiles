{ config, pkgs, ... }:

{
  # GitHub CLI: issues, sub-issues and PRs for the product-design workflow.
  home.packages = [
    pkgs.gh
  ];
}

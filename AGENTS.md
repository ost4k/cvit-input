## Secret storage

Never store real secrets in any Git worktree, including ignored files,
temporary copies and local exports. Use a separate protected secret store
outside all worktrees. Use only public templates and synthetic fixtures
for examples. Never print secret values or include them in logs.

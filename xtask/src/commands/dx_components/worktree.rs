//! Temporary git worktrees used while vendoring components.

use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

use anyhow::{Context, Result, bail};

use super::vendor::{path_to_string, run_command_owned};

/// Creates a unique temporary path for a worktree.
pub(super) fn new_temp_worktree_path(prefix: &str) -> Result<PathBuf> {
    let nonce = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .context("system clock appears to be before UNIX_EPOCH")?
        .as_nanos();

    Ok(std::env::temp_dir().join(format!("mydoo-{prefix}-{nonce}")))
}

/// Tracks temporary worktrees and removes them on completion.
pub(super) struct WorktreeCleanup {
    repo_root: PathBuf,
    keep_temp: bool,
    tracked_paths: Vec<PathBuf>,
}

impl WorktreeCleanup {
    /// Creates a new cleanup guard for worktree paths.
    pub(super) fn new(repo_root: PathBuf, keep_temp: bool) -> Self {
        Self {
            repo_root,
            keep_temp,
            tracked_paths: Vec::new(),
        }
    }

    /// Registers a worktree path for cleanup.
    pub(super) fn track(&mut self, path: PathBuf) {
        self.tracked_paths.push(path);
    }

    /// Cleans up all tracked worktrees unless keep-temp is enabled.
    pub(super) fn cleanup(&self) -> Result<()> {
        if self.keep_temp {
            eprintln!(
                "keeping temporary worktrees: {}",
                self.tracked_paths
                    .iter()
                    .map(|path| path.display().to_string())
                    .collect::<Vec<_>>()
                    .join(", ")
            );
            return Ok(());
        }

        let mut errors = Vec::new();
        for path in &self.tracked_paths {
            let args = vec![
                "worktree".to_string(),
                "remove".to_string(),
                "--force".to_string(),
                path_to_string(path),
            ];
            let output = run_command_owned(&self.repo_root, "git", &args)?;
            if !output.status.success() {
                errors.push(format!(
                    "failed to remove worktree {}: {}",
                    path.display(),
                    String::from_utf8_lossy(&output.stderr)
                ));
            }
        }

        if errors.is_empty() {
            return Ok(());
        }

        bail!("{}", errors.join("\n"))
    }
}

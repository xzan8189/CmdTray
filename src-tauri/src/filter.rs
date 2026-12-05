use regex::Regex;

const PREFIXES: &[&str] = &[
    "git", "docker", "npm", "npx", "yarn", "pnpm", "cd", "ls", "sudo", "cargo", "pip", "python",
    "node", "kubectl", "brew", "apt", "curl", "ssh", "cat", "grep", "chmod", "mkdir", "rm", "cp",
    "mv", "dir", "ipconfig", "cls", "Get-", "Set-", "New-", "Invoke-", "Remove-",
];

/// Euristica: il testo copiato sembra un comando di shell?
pub fn looks_like_command(s: &str) -> bool {
    let t = s.trim();
    if t.is_empty() || t.len() > 500 || t.lines().count() > 3 {
        return false;
    }
    let t = t.trim_start_matches(|c: char| c == '$' || c == '>' || c == '#' || c == ' ');
    let first = t.split_whitespace().next().unwrap_or("");
    let prefix = PREFIXES
        .iter()
        .any(|p| first == *p || (p.ends_with('-') && first.starts_with(p)));
    let words = t.split_whitespace().count();
    let flag = words >= 2
        && t.split_whitespace().any(|w| {
            w.starts_with("--") || (w.starts_with('-') && w.len() > 1 && w.len() <= 3)
        });
    let pipe = t.contains(" | ") || t.contains(" && ");
    prefix || flag || pipe
}

/// Oscura segreti evidenti (password=..., token: ..., api_key=...).
pub fn sanitize(s: &str) -> String {
    let re = Regex::new(r"(?i)(password|passwd|pwd|token|secret|api[_-]?key)(\s*[=:]\s*)\S+").unwrap();
    re.replace_all(s, "$1$2***").to_string()
}

pub fn shell_guess(s: &str) -> &'static str {
    let t = s.trim_start_matches(|c: char| c == '$' || c == '>' || c == ' ');
    let first = t.split_whitespace().next().unwrap_or("");
    if first.contains('-') && first.chars().next().map_or(false, |c| c.is_uppercase()) {
        "PS"
    } else if ["dir", "cls", "ipconfig", "copy", "del", "type"].contains(&first) || t.contains(" /") {
        "cmd"
    } else {
        "sh"
    }
}

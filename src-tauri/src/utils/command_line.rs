use std::path::Path;

pub fn split_command(line: &str) -> Vec<String> {
    let line = line.trim();
    if Path::new(line).is_file() {
        return vec![line.to_string()];
    }

    let mut parts = Vec::new();
    let mut current = None::<String>;
    let mut rest = line;
    while let Some(c) = rest.chars().next() {
        rest = &rest[c.len_utf8()..];
        if c.is_whitespace() {
            parts.extend(current.take());
            continue;
        }
        let part = current.get_or_insert_default();
        match closing_quote(c, rest) {
            Some(end) => {
                part.push_str(&rest[..end]);
                rest = &rest[end + c.len_utf8()..];
            }
            None => part.push(c),
        }
    }
    parts.extend(current);
    parts
}

fn closing_quote(c: char, rest: &str) -> Option<usize> {
    matches!(c, '"' | '\'').then(|| rest.find(c)).flatten()
}

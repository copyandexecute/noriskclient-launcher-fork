use super::class_file::ClassFile;
use std::collections::HashMap;
use std::io::{Cursor, Read, Seek};
use std::rc::Rc;
use std::time::{Duration, Instant};
use zip::ZipArchive;

const MAX_MANIFEST_BYTES: u64 = 1024 * 1024;
const MAX_CLASS_BYTES: u64 = 4 * 1024 * 1024;
const MAX_NESTED_JAR_BYTES: u64 = 48 * 1024 * 1024;
const MAX_UNPACKED_BYTES: u64 = 192 * 1024 * 1024;
const MAX_READING_TIME: Duration = Duration::from_secs(8);

pub struct Budget {
    bytes: u64,
    deadline: Instant,
}

impl Budget {
    pub fn new() -> Self {
        Self {
            bytes: MAX_UNPACKED_BYTES,
            deadline: Instant::now() + MAX_READING_TIME,
        }
    }

    pub fn is_spent(&self) -> bool {
        self.bytes == 0 || Instant::now() >= self.deadline
    }
}

pub struct Jar<R> {
    zip: ZipArchive<R>,
    classes: HashMap<String, Option<Rc<ClassFile>>>,
}

impl<R: Read + Seek> Jar<R> {
    pub fn open(source: R) -> Option<Self> {
        Some(Self {
            zip: ZipArchive::new(source).ok()?,
            classes: HashMap::new(),
        })
    }

    pub fn contains(&self, name: &str) -> bool {
        self.zip.index_for_name(name).is_some()
    }

    pub fn has_folder(&self, folder: &str) -> bool {
        self.zip
            .file_names()
            .any(|name| name.len() > folder.len() && name.starts_with(folder))
    }

    pub fn class_names(&self) -> Vec<String> {
        self.zip
            .file_names()
            .filter_map(|name| name.strip_suffix(".class"))
            .filter(|name| !name.starts_with("META-INF/"))
            .map(str::to_string)
            .collect()
    }

    fn read(&mut self, name: &str, limit: u64, budget: &mut Budget) -> Option<Vec<u8>> {
        if budget.is_spent() {
            return None;
        }
        let limit = limit.min(budget.bytes);
        let mut content = Vec::new();
        let entry = self.zip.by_name(name).ok()?;
        entry.take(limit + 1).read_to_end(&mut content).ok()?;
        let length = content.len() as u64;
        budget.bytes = budget.bytes.saturating_sub(length);
        (length <= limit).then_some(content)
    }

    pub fn text(&mut self, name: &str, budget: &mut Budget) -> Option<String> {
        let content = self.read(name, MAX_MANIFEST_BYTES, budget)?;
        let text = String::from_utf8_lossy(&content);
        Some(text.trim_start_matches('\u{feff}').to_string())
    }

    pub fn nested(&mut self, name: &str, budget: &mut Budget) -> Option<Jar<Cursor<Vec<u8>>>> {
        Jar::open(Cursor::new(self.read(name, MAX_NESTED_JAR_BYTES, budget)?))
    }

    pub fn class_bytes(&mut self, name: &str, budget: &mut Budget) -> Option<Vec<u8>> {
        self.read(&format!("{name}.class"), MAX_CLASS_BYTES, budget)
    }

    pub fn class(&mut self, name: &str, budget: &mut Budget) -> Option<Rc<ClassFile>> {
        if let Some(known) = self.classes.get(name) {
            return known.clone();
        }
        let class = self
            .class_bytes(name, budget)
            .and_then(|bytes| ClassFile::parse(&bytes))
            .map(Rc::new);
        self.classes.insert(name.to_string(), class.clone());
        class
    }
}

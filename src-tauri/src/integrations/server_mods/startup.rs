use super::class_file::Instruction;
use super::client_classes::is_client_class;
use super::jar::{Budget, Jar};
use std::collections::HashSet;
use std::io::{Read, Seek};

const MAX_CALL_DEPTH: usize = 32;
const MAX_METHODS: usize = 4000;

pub struct Startup<'a, R> {
    jar: &'a mut Jar<R>,
    budget: &'a mut Budget,
    visited: HashSet<(String, String, String)>,
}

impl<'a, R: Read + Seek> Startup<'a, R> {
    pub fn new(jar: &'a mut Jar<R>, budget: &'a mut Budget) -> Self {
        Self {
            jar,
            budget,
            visited: HashSet::new(),
        }
    }

    pub fn needs_client(&mut self, class: &str, methods: &[(&str, Option<&str>)]) -> bool {
        self.initializes_client(class, 0)
            || methods
                .iter()
                .any(|(name, descriptor)| self.runs_client(class, name, *descriptor, 0))
    }

    fn is_client_only(&self, class: &str) -> bool {
        is_client_class(class) && !self.jar.contains(&format!("{class}.class"))
    }

    fn inherits_client(&mut self, class: &str, depth: usize) -> bool {
        if self.is_client_only(class) {
            return true;
        }
        if depth > MAX_CALL_DEPTH {
            return false;
        }
        let Some(file) = self.jar.class(class, self.budget) else {
            return false;
        };
        file.super_name
            .iter()
            .chain(&file.interfaces)
            .any(|parent| self.inherits_client(parent, depth + 1))
    }

    fn initializes_client(&mut self, class: &str, depth: usize) -> bool {
        self.inherits_client(class, 0) || self.runs_client(class, "<clinit>", None, depth)
    }

    fn runs_client(&mut self, class: &str, name: &str, descriptor: Option<&str>, depth: usize) -> bool {
        if depth > MAX_CALL_DEPTH || self.visited.len() > MAX_METHODS || self.budget.is_spent() {
            return false;
        }
        let key = (class.to_string(), name.to_string(), descriptor.unwrap_or_default().to_string());
        if !self.visited.insert(key) {
            return false;
        }
        let Some(file) = self.jar.class(class, self.budget) else {
            return false;
        };
        let methods: Vec<_> = file
            .methods
            .iter()
            .filter(|method| method.name == name)
            .filter(|method| descriptor.is_none_or(|expected| method.descriptor == expected))
            .collect();
        if methods.is_empty() {
            return name != "<clinit>"
                && name != "<init>"
                && file
                    .super_name
                    .as_ref()
                    .is_some_and(|parent| self.runs_client(parent, name, descriptor, depth + 1));
        }
        methods.into_iter().any(|method| {
            file.certain_instructions(method)
                .into_iter()
                .any(|step| self.step_needs_client(step, depth + 1))
        })
    }

    fn step_needs_client(&mut self, step: Instruction, depth: usize) -> bool {
        match step {
            Instruction::Uses(class) => self.initializes_client(&class, depth),
            Instruction::Calls { owner, name, descriptor } => {
                self.initializes_client(&owner, depth)
                    || self.runs_client(&owner, &name, Some(&descriptor), depth)
            }
        }
    }
}

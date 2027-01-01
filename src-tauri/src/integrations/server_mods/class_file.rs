const MAX_ANNOTATION_DEPTH: usize = 8;

enum Constant {
    Text(String),
    Number(i32),
    Class(u16),
    Member(u16, u16),
    NameAndType(u16, u16),
    Other,
}

pub enum AnnotationValue {
    Flag(bool),
    Text(String),
    Name(String),
    List(Vec<AnnotationValue>),
    Other,
}

pub struct Annotation {
    pub type_name: String,
    pub values: Vec<(String, AnnotationValue)>,
}

pub struct Method {
    pub name: String,
    pub descriptor: String,
    pub code: Vec<u8>,
}

pub struct ClassFile {
    constants: Vec<Constant>,
    pub name: String,
    pub super_name: Option<String>,
    pub interfaces: Vec<String>,
    pub methods: Vec<Method>,
    pub annotations: Vec<Annotation>,
}

pub enum Instruction {
    Uses(String),
    Calls {
        owner: String,
        name: String,
        descriptor: String,
    },
}

struct Reader<'a> {
    bytes: &'a [u8],
}

impl<'a> Reader<'a> {
    fn take(&mut self, count: usize) -> Option<&'a [u8]> {
        let (taken, rest) = self.bytes.split_at_checked(count)?;
        self.bytes = rest;
        Some(taken)
    }

    fn u8(&mut self) -> Option<u8> {
        self.take(1)?.first().copied()
    }

    fn u16(&mut self) -> Option<u16> {
        self.take(2)?.try_into().ok().map(u16::from_be_bytes)
    }

    fn u32(&mut self) -> Option<u32> {
        self.take(4)?.try_into().ok().map(u32::from_be_bytes)
    }
}

impl ClassFile {
    pub fn parse(bytes: &[u8]) -> Option<Self> {
        let mut reader = Reader { bytes };
        if reader.u32()? != 0xCAFE_BABE {
            return None;
        }
        reader.take(4)?;

        let mut class = Self {
            constants: read_constants(&mut reader)?,
            name: String::new(),
            super_name: None,
            interfaces: Vec::new(),
            methods: Vec::new(),
            annotations: Vec::new(),
        };
        reader.take(2)?;
        class.name = class.class_name(reader.u16()?)?;
        class.super_name = class.class_name(reader.u16()?);
        for _ in 0..reader.u16()? {
            class.interfaces.extend(class.class_name(reader.u16()?));
        }
        for _ in 0..reader.u16()? {
            class.read_member(&mut reader)?;
        }
        for _ in 0..reader.u16()? {
            let method = class.read_member(&mut reader)?;
            class.methods.push(method);
        }
        for _ in 0..reader.u16()? {
            let (name, content) = class.read_attribute(&mut reader)?;
            if matches!(name, "RuntimeVisibleAnnotations" | "RuntimeInvisibleAnnotations") {
                let annotations = class.read_annotations(content).unwrap_or_default();
                class.annotations.extend(annotations);
            }
        }
        Some(class)
    }

    fn text(&self, index: u16) -> Option<&str> {
        match self.constants.get(usize::from(index))? {
            Constant::Text(text) => Some(text),
            _ => None,
        }
    }

    fn class_name(&self, index: u16) -> Option<String> {
        match self.constants.get(usize::from(index))? {
            Constant::Class(name) => self.text(*name).map(str::to_string),
            _ => None,
        }
    }

    fn call(&self, index: u16) -> Option<Instruction> {
        let Constant::Member(owner, signature) = self.constants.get(usize::from(index))? else {
            return None;
        };
        let Constant::NameAndType(name, descriptor) = self.constants.get(usize::from(*signature))? else {
            return None;
        };
        Some(Instruction::Calls {
            owner: self.class_name(*owner)?,
            name: self.text(*name)?.to_string(),
            descriptor: self.text(*descriptor)?.to_string(),
        })
    }

    fn field_owner(&self, index: u16) -> Option<Instruction> {
        match self.constants.get(usize::from(index))? {
            Constant::Member(owner, _) => self.class_name(*owner).map(Instruction::Uses),
            _ => None,
        }
    }

    fn read_attribute<'a>(&self, reader: &mut Reader<'a>) -> Option<(&str, &'a [u8])> {
        let name = reader.u16()?;
        let length = usize::try_from(reader.u32()?).ok()?;
        Some((self.text(name).unwrap_or_default(), reader.take(length)?))
    }

    fn read_member(&self, reader: &mut Reader) -> Option<Method> {
        reader.take(2)?;
        let name = self.text(reader.u16()?)?.to_string();
        let descriptor = self.text(reader.u16()?)?.to_string();
        let mut code = Vec::new();
        for _ in 0..reader.u16()? {
            let (attribute, content) = self.read_attribute(reader)?;
            if attribute == "Code" {
                code = unguarded_code(content).unwrap_or_default().to_vec();
            }
        }
        Some(Method { name, descriptor, code })
    }

    fn read_annotations(&self, content: &[u8]) -> Option<Vec<Annotation>> {
        let mut reader = Reader { bytes: content };
        let count = reader.u16()?;
        (0..count).map(|_| self.read_annotation(&mut reader, 0)).collect()
    }

    fn read_annotation(&self, reader: &mut Reader, depth: usize) -> Option<Annotation> {
        let type_name = self.text(reader.u16()?)?.to_string();
        let mut values = Vec::new();
        for _ in 0..reader.u16()? {
            let name = self.text(reader.u16()?)?.to_string();
            values.push((name, self.read_annotation_value(reader, depth + 1)?));
        }
        Some(Annotation { type_name, values })
    }

    fn read_annotation_value(&self, reader: &mut Reader, depth: usize) -> Option<AnnotationValue> {
        if depth > MAX_ANNOTATION_DEPTH {
            return None;
        }
        Some(match reader.u8()? {
            b'Z' => {
                let index = usize::from(reader.u16()?);
                AnnotationValue::Flag(matches!(self.constants.get(index)?, Constant::Number(1)))
            }
            b's' | b'c' => AnnotationValue::Text(self.text(reader.u16()?)?.to_string()),
            b'e' => {
                reader.take(2)?;
                AnnotationValue::Name(self.text(reader.u16()?)?.to_string())
            }
            b'[' => {
                let count = reader.u16()?;
                let values: Option<_> = (0..count)
                    .map(|_| self.read_annotation_value(reader, depth + 1))
                    .collect();
                AnnotationValue::List(values?)
            }
            b'@' => {
                self.read_annotation(reader, depth + 1)?;
                AnnotationValue::Other
            }
            _ => {
                reader.take(2)?;
                AnnotationValue::Other
            }
        })
    }

    pub fn certain_instructions(&self, method: &Method) -> Vec<Instruction> {
        let mut found = Vec::new();
        let mut reader = Reader { bytes: &method.code };
        while let Some(opcode) = reader.u8() {
            let operands = match opcode {
                0x10 | 0x12 | 0x15..=0x19 | 0x36..=0x3a | 0xbc => 1,
                0x11 | 0x13 | 0x14 | 0x84 | 0xb2..=0xb8 | 0xbb | 0xbd | 0xc0 | 0xc1 => 2,
                0xc5 => 3,
                0xb9 | 0xba => 4,
                0x99..=0xb1 | 0xbf | 0xc4 | 0xc6..=0xff => break,
                _ => 0,
            };
            let Some(operands) = reader.take(operands) else {
                break;
            };
            let Some(index) = operands.first_chunk().copied().map(u16::from_be_bytes) else {
                continue;
            };
            found.extend(match opcode {
                0xb2 | 0xb3 => self.field_owner(index),
                0xb6..=0xb8 => self.call(index),
                0xbb => self.class_name(index).map(Instruction::Uses),
                _ => None,
            });
        }
        found
    }
}

fn read_constants(reader: &mut Reader) -> Option<Vec<Constant>> {
    let count = usize::from(reader.u16()?);
    let mut constants = vec![Constant::Other];
    while constants.len() < count {
        let tag = reader.u8()?;
        constants.push(match tag {
            1 => {
                let length = usize::from(reader.u16()?);
                Constant::Text(String::from_utf8_lossy(reader.take(length)?).into_owned())
            }
            3 => Constant::Number(reader.u32()? as i32),
            7 => Constant::Class(reader.u16()?),
            9..=11 => Constant::Member(reader.u16()?, reader.u16()?),
            12 => Constant::NameAndType(reader.u16()?, reader.u16()?),
            4 | 17 | 18 => skip(reader, 4)?,
            5 | 6 => skip(reader, 8)?,
            8 | 16 | 19 | 20 => skip(reader, 2)?,
            15 => skip(reader, 3)?,
            _ => return None,
        });
        if matches!(tag, 5 | 6) {
            constants.push(Constant::Other);
        }
    }
    Some(constants)
}

fn skip(reader: &mut Reader, count: usize) -> Option<Constant> {
    reader.take(count).map(|_| Constant::Other)
}

fn unguarded_code(attribute: &[u8]) -> Option<&[u8]> {
    let mut reader = Reader { bytes: attribute };
    reader.take(4)?;
    let length = usize::try_from(reader.u32()?).ok()?;
    let code = reader.take(length)?;
    let mut end = code.len();
    for _ in 0..reader.u16()? {
        end = end.min(usize::from(reader.u16()?));
        reader.take(6)?;
    }
    code.get(..end)
}

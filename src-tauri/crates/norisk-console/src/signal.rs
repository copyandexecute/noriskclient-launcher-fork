use crate::wire::WireError;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SignalKind {
    Offer,
    Answer,
    Candidate,
    Error,
}

impl SignalKind {
    const ALL: [Self; 4] = [Self::Offer, Self::Answer, Self::Candidate, Self::Error];

    fn name(self) -> &'static str {
        match self {
            Self::Offer => "CONNECTREQUEST",
            Self::Answer => "CONNECTRESPONSE",
            Self::Candidate => "CANDIDATEADD",
            Self::Error => "CONNECTERROR",
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Signal {
    pub kind: SignalKind,
    pub connection: u64,
    pub data: String,
}

impl Signal {
    pub fn parse(text: &str) -> Result<Self, WireError> {
        let mut parts = text.splitn(3, ' ');
        let (Some(name), Some(connection), Some(data)) = (parts.next(), parts.next(), parts.next()) else {
            return Err(WireError::Invalid("a signal needs three parts"));
        };
        let kind = SignalKind::ALL.into_iter().find(|kind| kind.name() == name).ok_or(WireError::Invalid("unknown signal"))?;
        let connection = connection.parse().map_err(|_| WireError::Invalid("the connection id is not a number"))?;
        Ok(Self { kind, connection, data: data.to_owned() })
    }

    pub fn text(&self) -> String {
        format!("{} {} {}", self.kind.name(), self.connection, self.data)
    }
}

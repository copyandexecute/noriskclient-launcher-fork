use oboe::{
    AudioInputCallback, AudioInputStreamSafe, AudioOutputCallback, AudioOutputStreamSafe, AudioStream, AudioStreamAsync, AudioStreamBuilder,
    DataCallbackResult, Error, Input, InputPreset, Mono, Output, SampleRateConversionQuality, Usage,
};

use crate::audio::{AudioDevice, AudioError, AudioIo, AudioStarted, CaptureSink, FailureHook, PlaybackSource, SAMPLE_RATE};

pub fn input_devices() -> Vec<AudioDevice> {
    Vec::new()
}

pub fn output_devices() -> Vec<AudioDevice> {
    Vec::new()
}

struct Microphone {
    sink: CaptureSink,
    on_failure: Option<FailureHook>,
}

struct Speaker {
    source: PlaybackSource,
    on_failure: Option<FailureHook>,
}

fn failed(hook: &Option<FailureHook>, error: Error) {
    log::warn!("[Voice] Audio stream error: {error}");
    if let Some(hook) = hook {
        hook();
    }
}

impl AudioInputCallback for Microphone {
    type FrameType = (i16, Mono);

    fn on_error_after_close(&mut self, _: &mut dyn AudioInputStreamSafe, error: Error) {
        failed(&self.on_failure, error);
    }

    fn on_audio_ready(&mut self, _: &mut dyn AudioInputStreamSafe, pcm: &[i16]) -> DataCallbackResult {
        (self.sink)(pcm);
        DataCallbackResult::Continue
    }
}

impl AudioOutputCallback for Speaker {
    type FrameType = (i16, Mono);

    fn on_error_after_close(&mut self, _: &mut dyn AudioOutputStreamSafe, error: Error) {
        failed(&self.on_failure, error);
    }

    fn on_audio_ready(&mut self, _: &mut dyn AudioOutputStreamSafe, pcm: &mut [i16]) -> DataCallbackResult {
        (self.source)(pcm);
        DataCallbackResult::Continue
    }
}

fn err(e: Error) -> AudioError {
    AudioError(e.to_string())
}

fn open_microphone(callback: Microphone) -> Result<AudioStreamAsync<Input, Microphone>, AudioError> {
    let mut stream = AudioStreamBuilder::default()
        .set_input()
        .set_mono()
        .set_i16()
        .set_shared()
        .set_input_preset(InputPreset::VoiceCommunication)
        .set_sample_rate(SAMPLE_RATE as i32)
        .set_sample_rate_conversion_quality(SampleRateConversionQuality::Medium)
        .set_format_conversion_allowed(true)
        .set_channel_conversion_allowed(true)
        .set_callback(callback)
        .open_stream()
        .map_err(err)?;
    stream.start().map_err(err)?;
    Ok(stream)
}

fn open_speaker(callback: Speaker) -> Result<AudioStreamAsync<Output, Speaker>, AudioError> {
    let mut stream = AudioStreamBuilder::default()
        .set_output()
        .set_mono()
        .set_i16()
        .set_shared()
        .set_usage(Usage::VoiceCommunication)
        .set_sample_rate(SAMPLE_RATE as i32)
        .set_sample_rate_conversion_quality(SampleRateConversionQuality::Medium)
        .set_format_conversion_allowed(true)
        .set_channel_conversion_allowed(true)
        .set_callback(callback)
        .open_stream()
        .map_err(err)?;
    stream.start().map_err(err)?;
    Ok(stream)
}

#[derive(Default)]
pub struct DeviceAudio {
    pub input: Option<String>,
    pub output: Option<String>,
    pub on_failure: Option<FailureHook>,
    microphone: Option<AudioStreamAsync<Input, Microphone>>,
    speaker: Option<AudioStreamAsync<Output, Speaker>>,
}

impl AudioIo for DeviceAudio {
    fn start(&mut self, capture: CaptureSink, playback: PlaybackSource) -> Result<AudioStarted, AudioError> {
        self.stop();
        self.speaker = Some(open_speaker(Speaker { source: playback, on_failure: self.on_failure.clone() })?);
        self.microphone = open_microphone(Microphone { sink: capture, on_failure: self.on_failure.clone() })
            .inspect_err(|e| log::warn!("[Voice] Playing without a microphone: {e}"))
            .ok();
        Ok(AudioStarted { microphone: self.microphone.is_some() })
    }

    fn stop(&mut self) {
        self.microphone = None;
        self.speaker = None;
    }
}

use std::ffi::c_void;
use std::mem::size_of;
use std::ptr::{null_mut, NonNull};

use block2::RcBlock;
use objc2::rc::Retained;
use objc2::runtime::{Bool, NSObjectProtocol, ProtocolObject};
use objc2_audio_toolbox::{
    kAudioOutputUnitProperty_EnableIO, kAudioOutputUnitProperty_SetInputCallback, kAudioUnitManufacturer_Apple, kAudioUnitProperty_MaximumFramesPerSlice,
    kAudioUnitProperty_SetRenderCallback, kAudioUnitProperty_StreamFormat, kAudioUnitScope_Global, kAudioUnitScope_Input, kAudioUnitScope_Output,
    kAudioUnitSubType_VoiceProcessingIO, kAudioUnitType_Output, AURenderCallbackStruct, AudioComponentDescription, AudioComponentFindNext,
    AudioComponentInstanceDispose, AudioComponentInstanceNew, AudioOutputUnitStart, AudioOutputUnitStop, AudioUnit, AudioUnitInitialize,
    AudioUnitPropertyID, AudioUnitRender, AudioUnitRenderActionFlags, AudioUnitScope, AudioUnitSetProperty, AudioUnitUninitialize,
};
use objc2_avf_audio::{
    AVAudioSession, AVAudioSessionCategoryOptions, AVAudioSessionCategoryPlayAndRecord, AVAudioSessionInterruptionNotification,
    AVAudioSessionInterruptionType, AVAudioSessionInterruptionTypeKey, AVAudioSessionMediaServicesWereResetNotification, AVAudioSessionModeVoiceChat,
    AVAudioSessionSetActiveOptions,
};
use objc2_core_audio_types::{
    kAudioFormatFlagIsPacked, kAudioFormatFlagIsSignedInteger, kAudioFormatLinearPCM, AudioBuffer, AudioBufferList, AudioStreamBasicDescription,
    AudioTimeStamp,
};
use objc2_foundation::{NSNotification, NSNotificationCenter, NSNotificationName, NSNumber};

use crate::audio::{AudioDevice, AudioError, AudioIo, AudioStarted, CaptureSink, FailureHook, PlaybackSource, SAMPLE_RATE};

const SPEAKER_BUS: u32 = 0;
const MICROPHONE_BUS: u32 = 1;
const SAMPLE_BYTES: u32 = size_of::<i16>() as u32;
const LOCKED_SCREEN_FRAMES: u32 = 4096;

pub fn input_devices() -> Vec<AudioDevice> {
    Vec::new()
}

pub fn output_devices() -> Vec<AudioDevice> {
    Vec::new()
}

pub fn ask_for_microphone(answered: impl Fn(bool) + 'static) {
    let answered = RcBlock::new(move |granted: Bool| answered(granted.as_bool()));
    #[allow(deprecated)]
    unsafe {
        AVAudioSession::sharedInstance().requestRecordPermission(&answered)
    };
}

pub fn activate_session() -> Result<(), AudioError> {
    let failed = |e: Retained<objc2_foundation::NSError>| AudioError(e.localizedDescription().to_string());
    unsafe {
        let (Some(category), Some(mode)) = (AVAudioSessionCategoryPlayAndRecord, AVAudioSessionModeVoiceChat) else {
            return Err(AudioError("no call audio on this device".into()));
        };
        let session = AVAudioSession::sharedInstance();
        let options = AVAudioSessionCategoryOptions::DefaultToSpeaker | AVAudioSessionCategoryOptions::AllowBluetoothHFP;
        session.setCategory_mode_options_error(category, mode, options).map_err(failed)?;
        session.setActive_error(true).map_err(failed)
    }
}

pub fn release_session() {
    let released = unsafe { AVAudioSession::sharedInstance().setActive_withOptions_error(false, AVAudioSessionSetActiveOptions::NotifyOthersOnDeactivation) };
    if let Err(e) = released {
        log::warn!("[Voice] Could not release the audio session: {}", e.localizedDescription());
    }
}

struct Microphone {
    unit: AudioUnit,
    sink: CaptureSink,
    pcm: Vec<i16>,
}

unsafe extern "C-unwind" fn microphone_ready(
    context: NonNull<c_void>,
    flags: NonNull<AudioUnitRenderActionFlags>,
    time: NonNull<AudioTimeStamp>,
    bus: u32,
    frames: u32,
    _: *mut AudioBufferList,
) -> i32 {
    let microphone = context.cast::<Microphone>().as_mut();
    microphone.pcm.resize(frames as usize, 0);
    let buffer = AudioBuffer { mNumberChannels: 1, mDataByteSize: frames * SAMPLE_BYTES, mData: microphone.pcm.as_mut_ptr().cast() };
    let mut buffers = AudioBufferList { mNumberBuffers: 1, mBuffers: [buffer] };
    let status = AudioUnitRender(microphone.unit, flags.as_ptr(), time, bus, frames, NonNull::from(&mut buffers));
    if status == 0 {
        (microphone.sink)(&microphone.pcm);
    }
    status
}

unsafe extern "C-unwind" fn speaker_ready(
    context: NonNull<c_void>,
    _: NonNull<AudioUnitRenderActionFlags>,
    _: NonNull<AudioTimeStamp>,
    _: u32,
    frames: u32,
    buffers: *mut AudioBufferList,
) -> i32 {
    let source = context.cast::<PlaybackSource>().as_mut();
    if let Some(buffer) = buffers.as_ref().map(|list| list.mBuffers[0]).filter(|buffer| !buffer.mData.is_null()) {
        source(std::slice::from_raw_parts_mut(buffer.mData.cast(), frames as usize));
    }
    0
}

fn check(status: i32, step: &str) -> Result<(), AudioError> {
    (status == 0).then_some(()).ok_or_else(|| AudioError(format!("{step} failed with {status}")))
}

fn pcm_format() -> AudioStreamBasicDescription {
    AudioStreamBasicDescription {
        mSampleRate: SAMPLE_RATE as f64,
        mFormatID: kAudioFormatLinearPCM,
        mFormatFlags: kAudioFormatFlagIsSignedInteger | kAudioFormatFlagIsPacked,
        mBytesPerPacket: SAMPLE_BYTES,
        mFramesPerPacket: 1,
        mBytesPerFrame: SAMPLE_BYTES,
        mChannelsPerFrame: 1,
        mBitsPerChannel: SAMPLE_BYTES * 8,
        mReserved: 0,
    }
}

struct CallUnit {
    unit: AudioUnit,
    microphone: *mut Microphone,
    speaker: *mut PlaybackSource,
}

impl CallUnit {
    fn start(capture: CaptureSink, playback: PlaybackSource) -> Result<Self, AudioError> {
        let call = Self::create(capture, playback)?;
        call.set(kAudioOutputUnitProperty_EnableIO, kAudioUnitScope_Input, MICROPHONE_BUS, &1u32, "Enabling the microphone")?;
        call.set(kAudioUnitProperty_StreamFormat, kAudioUnitScope_Output, MICROPHONE_BUS, &pcm_format(), "Setting the microphone format")?;
        call.set(kAudioUnitProperty_StreamFormat, kAudioUnitScope_Input, SPEAKER_BUS, &pcm_format(), "Setting the speaker format")?;
        call.set(kAudioUnitProperty_MaximumFramesPerSlice, kAudioUnitScope_Global, SPEAKER_BUS, &LOCKED_SCREEN_FRAMES, "Setting the slice size")?;
        let microphone = AURenderCallbackStruct { inputProc: Some(microphone_ready), inputProcRefCon: call.microphone.cast() };
        call.set(kAudioOutputUnitProperty_SetInputCallback, kAudioUnitScope_Global, MICROPHONE_BUS, &microphone, "Connecting the microphone")?;
        let speaker = AURenderCallbackStruct { inputProc: Some(speaker_ready), inputProcRefCon: call.speaker.cast() };
        call.set(kAudioUnitProperty_SetRenderCallback, kAudioUnitScope_Input, SPEAKER_BUS, &speaker, "Connecting the speaker")?;
        check(unsafe { AudioUnitInitialize(call.unit) }, "Preparing the call audio")?;
        check(unsafe { AudioOutputUnitStart(call.unit) }, "Starting the call audio")?;
        Ok(call)
    }

    fn create(capture: CaptureSink, playback: PlaybackSource) -> Result<Self, AudioError> {
        let mut wanted = AudioComponentDescription {
            componentType: kAudioUnitType_Output,
            componentSubType: kAudioUnitSubType_VoiceProcessingIO,
            componentManufacturer: kAudioUnitManufacturer_Apple,
            componentFlags: 0,
            componentFlagsMask: 0,
        };
        let mut unit: AudioUnit = null_mut();
        let component = unsafe { AudioComponentFindNext(null_mut(), NonNull::from(&mut wanted)) };
        if component.is_null() {
            return Err(AudioError("no call audio on this device".into()));
        }
        check(unsafe { AudioComponentInstanceNew(component, NonNull::from(&mut unit)) }, "Opening the call audio")?;
        let microphone = Box::into_raw(Box::new(Microphone { unit, sink: capture, pcm: Vec::with_capacity(LOCKED_SCREEN_FRAMES as usize) }));
        Ok(Self { unit, microphone, speaker: Box::into_raw(Box::new(playback)) })
    }

    fn set<T>(&self, property: AudioUnitPropertyID, scope: AudioUnitScope, bus: u32, value: &T, step: &str) -> Result<(), AudioError> {
        let status = unsafe { AudioUnitSetProperty(self.unit, property, scope, bus, (value as *const T).cast(), size_of::<T>() as u32) };
        check(status, step)
    }
}

impl Drop for CallUnit {
    fn drop(&mut self) {
        unsafe {
            AudioOutputUnitStop(self.unit);
            AudioUnitUninitialize(self.unit);
            AudioComponentInstanceDispose(self.unit);
            drop(Box::from_raw(self.microphone));
            drop(Box::from_raw(self.speaker));
        }
    }
}

struct Observer(Retained<ProtocolObject<dyn NSObjectProtocol>>);

impl Observer {
    fn new(name: Option<&NSNotificationName>, react: impl Fn(&NSNotification) + 'static) -> Self {
        let block = RcBlock::new(move |notification: NonNull<NSNotification>| react(unsafe { notification.as_ref() }));
        Self(unsafe { NSNotificationCenter::defaultCenter().addObserverForName_object_queue_usingBlock(name, None, None, &block) })
    }
}

impl Drop for Observer {
    fn drop(&mut self) {
        unsafe { NSNotificationCenter::defaultCenter().removeObserver(self.0.as_ref()) };
    }
}

fn interruption_ended(notification: &NSNotification) -> bool {
    let Some(key) = (unsafe { AVAudioSessionInterruptionTypeKey }) else { return false };
    notification
        .userInfo()
        .and_then(|info| info.objectForKey(key))
        .and_then(|kind| kind.downcast::<NSNumber>().ok())
        .is_some_and(|kind| kind.as_usize() == AVAudioSessionInterruptionType::Ended.0)
}

fn watch_for_interruptions(hook: FailureHook) -> [Observer; 2] {
    let reset = hook.clone();
    unsafe {
        [
            Observer::new(AVAudioSessionInterruptionNotification, move |notification| {
                if interruption_ended(notification) {
                    hook();
                }
            }),
            Observer::new(AVAudioSessionMediaServicesWereResetNotification, move |_| reset()),
        ]
    }
}

#[derive(Default)]
pub struct DeviceAudio {
    pub input: Option<String>,
    pub output: Option<String>,
    pub on_failure: Option<FailureHook>,
    call: Option<CallUnit>,
    observers: Option<[Observer; 2]>,
}

impl AudioIo for DeviceAudio {
    fn start(&mut self, capture: CaptureSink, playback: PlaybackSource) -> Result<AudioStarted, AudioError> {
        self.stop();
        self.call = Some(CallUnit::start(capture, playback)?);
        self.observers = self.on_failure.clone().map(watch_for_interruptions);
        Ok(AudioStarted { microphone: true })
    }

    fn stop(&mut self) {
        self.observers = None;
        self.call = None;
    }
}

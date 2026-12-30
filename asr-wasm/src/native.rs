// SPDX-License-Identifier: GPL-3.0-or-later
use jni::{objects::*, sys::*, JNIEnv};
use std::{ffi::*, ptr};
extern "C" {
    fn tinyasr_load(a: *const u8, al: usize, v: *const u8, vl: usize, e: *mut u8, el: usize) -> *mut c_void;
    fn tinyasr_file_new(m: *mut c_void, lang: *const c_char, beam: u32, e: *mut u8, el: usize) -> *mut c_void;
    fn tinyasr_file_push(f: *mut c_void, pcm: *const f32, n: usize);
    fn tinyasr_file_finish(f: *mut c_void);
    fn tinyasr_file_next(f: *mut c_void) -> *const c_char;
    fn tinyasr_file_free(f: *mut c_void);
    fn tinyasr_free(m: *mut c_void);
}
#[no_mangle]
pub unsafe extern "system" fn Java_ir_tanin_asr_AsrPlugin_nStart(env: JNIEnv, _: JClass, asr: JByteArray, vad: JByteArray) -> jlong {
    let a = env.convert_byte_array(&asr).unwrap_or_default();
    let v = env.convert_byte_array(&vad).unwrap_or_default();
    let mut err = [0u8; 512];
    tinyasr_load(a.as_ptr(), a.len(), v.as_ptr(), v.len(), err.as_mut_ptr(), 512) as jlong
}

/// یک تکهٔ صوت ۱۶ بیتی؛ هم‌زمان از چند رشته صدا زده می‌شود (مدل مشترک، file جدا)
#[no_mangle]
pub unsafe extern "system" fn Java_ir_tanin_asr_AsrPlugin_nRun(env: JNIEnv, _: JClass, h: jlong, pcm: JByteArray) -> jstring {
    let b = env.convert_byte_array(&pcm).unwrap_or_default();
    let x: Vec<f32> = b.chunks_exact(2).map(|c| i16::from_le_bytes([c[0], c[1]]) as f32 / 32768.0).collect();
    let mut err = [0u8; 512];
    let f = tinyasr_file_new(h as *mut c_void, b"fa\0".as_ptr().cast(), 4, err.as_mut_ptr(), 512);
    if f.is_null() { return ptr::null_mut(); }
    tinyasr_file_push(f, x.as_ptr(), x.len());
    tinyasr_file_finish(f);
    let mut out = Vec::new();
    loop {
        let p = tinyasr_file_next(f);
        if p.is_null() { break; }
        out.push(CStr::from_ptr(p).to_string_lossy().into_owned());
    }
    tinyasr_file_free(f);
    env.new_string(format!("[{}]", out.join(","))).map(|j| j.into_raw()).unwrap_or(ptr::null_mut())
}

#[no_mangle]
pub unsafe extern "system" fn Java_ir_tanin_asr_AsrPlugin_nStop(_: JNIEnv, _: JClass, h: jlong) {
    tinyasr_free(h as *mut c_void);
}

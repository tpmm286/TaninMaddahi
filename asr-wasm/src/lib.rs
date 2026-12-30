// SPDX-License-Identifier: GPL-3.0-or-later
extern crate tinyasr;
#[no_mangle]
pub extern "C" fn tm_alloc(n: usize) -> *mut u8 {
    unsafe { std::alloc::alloc(std::alloc::Layout::from_size_align_unchecked(n.max(1), 16)) }
}
#[no_mangle]
pub unsafe extern "C" fn tm_free(p: *mut u8, n: usize) {
    std::alloc::dealloc(p, std::alloc::Layout::from_size_align_unchecked(n.max(1), 16))
}
#[cfg(target_os = "android")]
mod native;

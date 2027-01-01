use std::io::{Cursor, Read};
use zip::ZipArchive;

const MIB: usize = 1024 * 1024;

#[link(wasm_import_module = "reader")]
extern "C" {
    fn begin_entry(name: *const u8, length: usize);
    fn send_chunk(data: *const u8, length: usize, finished: u32);
}

// JS instantiates one module per import; the worker releases its memory on exit.
#[no_mangle]
pub extern "C" fn reserve_input(size: usize) -> *mut u8 {
    if size > 256 * MIB { return std::ptr::null_mut(); }
    Box::into_raw(vec![0u8; size].into_boxed_slice()) as *mut u8
}

fn unpack(bytes: &[u8]) -> Result<(), u32> {
    let mut archive = ZipArchive::new(Cursor::new(bytes)).map_err(|_| 1u32)?;
    if archive.len() > 10000 { return Err(2); }
    let mut model_bytes = 0usize;
    let mut config_bytes = 0usize;
    let mut buffer = [0u8; 32768];
    for index in 0..archive.len() {
        let name = archive.by_index_raw(index).map_err(|_| 1u32)?.name().replace('\\', "/").to_ascii_lowercase();
        let path = name.strip_prefix('/').unwrap_or(&name);
        let (count, limit) = match path {
            "metadata/model_settings.config" | "metadata/project_settings.config" => (&mut config_bytes, 8*MIB),
            path if path.ends_with(".model") => (&mut model_bytes, 384*MIB),
            _ => continue,
        };
        let mut file = archive.by_index(index).map_err(|_| 1u32)?;
        if file.size() > (limit-*count) as u64 { return Err(2); }
        unsafe { begin_entry(path.as_ptr(), path.len()); }
        loop {
            let length = file.read(&mut buffer).map_err(|_| 1u32)?;
            *count += length;
            if *count > limit { return Err(2); }
            unsafe { send_chunk(buffer.as_ptr(), length, (length == 0) as u32); }
            if length == 0 { break; }
        }
    }
    Ok(())
}

#[no_mangle]
pub unsafe extern "C" fn unpack_input(ptr: *mut u8, length: usize) -> u32 {
    let bytes = Box::from_raw(std::ptr::slice_from_raw_parts_mut(ptr, length));
    unpack(&bytes).err().unwrap_or(0)
}

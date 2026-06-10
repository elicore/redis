/* WASM-compatible listpack validation and operations header
 * 
 * This header provides WASM-safe alternatives to listpack operations
 * that fail due to memory validation issues in the WASM linear memory model.
 */

#ifndef __WASM_LISTPACK_COMPAT_H
#define __WASM_LISTPACK_COMPAT_H

#ifdef __EMSCRIPTEN__

#include "listpack.h"

/* WASM-safe listpack validation functions */
int wasmLpValidateNext(unsigned char *lp, unsigned char **pp, size_t lpbytes);
void wasmLpAssertValidEntry(unsigned char* lp, size_t lpbytes, unsigned char *p);
unsigned char *wasmLpNew(size_t capacity);
int wasmLpValidateIntegrity(unsigned char *lp, size_t size, int deep, 
                           listpackValidateEntryCB entry_cb, void *cb_userdata);
int shouldUseWasmSafeValidation(void);

/* Macros to replace problematic listpack functions in WASM builds */
#define LP_VALIDATE_NEXT(lp, pp, lpbytes) wasmLpValidateNext(lp, pp, lpbytes)
#define LP_ASSERT_VALID_ENTRY(lp, lpbytes, p) wasmLpAssertValidEntry(lp, lpbytes, p)
#define LP_NEW(capacity) wasmLpNew(capacity)
#define LP_VALIDATE_INTEGRITY(lp, size, deep, cb, userdata) \
    wasmLpValidateIntegrity(lp, size, deep, cb, userdata)

#else

/* Native builds use the original functions */
#define LP_VALIDATE_NEXT(lp, pp, lpbytes) lpValidateNext(lp, pp, lpbytes)
#define LP_ASSERT_VALID_ENTRY(lp, lpbytes, p) lpAssertValidEntry(lp, lpbytes, p)
#define LP_NEW(capacity) lpNew(capacity)
#define LP_VALIDATE_INTEGRITY(lp, size, deep, cb, userdata) \
    lpValidateIntegrity(lp, size, deep, cb, userdata)

#endif /* __EMSCRIPTEN__ */

#endif /* __WASM_LISTPACK_COMPAT_H */
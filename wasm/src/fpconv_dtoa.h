#ifndef FPCONV_DTOA_H
#define FPCONV_DTOA_H

/* WASM-compatible fallback for fpconv_dtoa functionality */
#include <stdio.h>

/* Fallback to snprintf for WASM environment (safe version) */
static inline int fpconv_dtoa(double value, char *buf) {
    return snprintf(buf, 32, "%.17g", value);
}

#endif /* FPCONV_DTOA_H */
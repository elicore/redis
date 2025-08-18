#ifndef FAST_FLOAT_STRTOD_H
#define FAST_FLOAT_STRTOD_H

/* WASM-compatible fallback for fast_float_strtod functionality */
#include <stdlib.h>

/* Fallback to standard strtod for WASM environment */
static inline double fast_float_strtod(const char *str, char **endptr) {
    return strtod(str, endptr);
}

#endif /* FAST_FLOAT_STRTOD_H */
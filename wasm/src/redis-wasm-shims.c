/* Minimal shims for mstr* helpers used by some core procs.
 *
 * These are intentionally small, sds-backed implementations that provide
 * the runtime symbols expected by the trimmed WASM build. They aim to be
 * safe and sufficient for basic command execution (HSET/HGET/etc) used in
 * the functional tests. They do not implement full mstr metadata features.
 *
 * Files edited: wasm/src/redis-wasm-shims.c
 */

#include "mstr.h"
#include "sds.h"
#include "zmalloc.h"
#include <string.h>
#include <stdlib.h>
#include <stdio.h>

/* mstr is typedef'd in mstr.h (usually char*). We'll use sds as the backing
 * representation since sds is available in the trimmed build. */

/* Create an mstr from initStr (or allocate empty when initStr==NULL).
 * We ignore trymalloc semantics and always allocate via sds/zmalloc as needed.
 */
mstr mstrNew(const char *initStr, size_t lenStr, int trymalloc) {
    (void)trymalloc; /* not used in this shim */

    if (initStr == NULL) {
        /* allocate zero-length sds */
        sds s = sdsnewlen("", 0);
        return (mstr)s;
    }
    /* Create sds from provided pointer and length (may contain binary data) */
    sds s = sdsnewlen(initStr, lenStr);
    return (mstr)s;
}

/* Create an mstr with meta (not supported here) -> fallback to simple mstrNew */
mstr mstrNewWithMeta(struct mstrKind *kind, const char *initStr, size_t lenStr, mstrFlags metaFlags, int trymalloc) {
    (void)kind;
    (void)metaFlags;
    (void)trymalloc;
    return mstrNew(initStr, lenStr, 0);
}

/* Copy mstr; ignore metadata handling */
mstr mstrNewCopy(struct mstrKind *kind, mstr src, mstrFlags newFlags) {
    (void)kind;
    (void)newFlags;
    if (!src) return NULL;
    size_t len = mstrlen(src);
    return mstrNew(src, len, 0);
}

/* Free mstr */
void mstrFree(struct mstrKind *kind, mstr s) {
    (void)kind;
    if (!s) return;
    sdsfree((sds)s);
}

/* Return length */
size_t mstrlen(const mstr s) {
    if (!s) return 0;
    return sdslen((sds)s);
}

/* Minimal implementations to satisfy callers that may request alloc pointer.
 * For sds-backed mstr, the allocation pointer for SDS hdr is not required
 * by most callers in our trimmed runtime. Return the pointer to the string
 * itself to keep API compatible for basic usage.
 */
void *mstrGetStartAlloc(mstr s, struct mstrKind *kind) {
    (void)kind;
    return (void*)s;
}

/* Minimal mstrFlagsRef helper. We always report "no metadata" and return a
 * pointer to a static zeroed flags value for safety.
 */
static mstrFlags __wasm_mstr_zero_flags = 0;

mstrFlags *mstrFlagsRef(mstr s) {
    (void)s;
    return &__wasm_mstr_zero_flags;
}

/* Note: mstrIsMetaAttached is defined as a static inline in mstr.h.
 * Defining it here would conflict; the header's inline will be used.
 */

/* Minimal stub for mstrPrint used only in tests/debug */
void mstrPrint(mstr s, struct mstrKind *kind, int verbose) {
    (void)kind;
    (void)verbose;
    if (!s) return;
    printf("[wasm-mstr-shim] %s\n", s);
}

/* ========== WASM System Call Shims ========== */

#include <emscripten.h>
#include <sys/utsname.h>
#include <stdarg.h>

/* System call shim for uname - required by INFO command */
int __syscall_uname(struct utsname *buf) {
    if (!buf) return -1;
    
    /* Provide fake uname information for WASM environment */
    strncpy(buf->sysname, "WebAssembly", sizeof(buf->sysname) - 1);
    strncpy(buf->nodename, "wasm-redis", sizeof(buf->nodename) - 1);
    strncpy(buf->release, "1.0.0", sizeof(buf->release) - 1);
    strncpy(buf->version, "WASM", sizeof(buf->version) - 1);
    strncpy(buf->machine, "wasm32", sizeof(buf->machine) - 1);
    
    /* Null-terminate all fields */
    buf->sysname[sizeof(buf->sysname) - 1] = '\0';
    buf->nodename[sizeof(buf->nodename) - 1] = '\0';
    buf->release[sizeof(buf->release) - 1] = '\0';
    buf->version[sizeof(buf->version) - 1] = '\0';
    buf->machine[sizeof(buf->machine) - 1] = '\0';
    
    return 0;
}

/* Server panic function - safe implementation for WASM */
void _serverPanic(const char *file, int line, const char *msg, ...) {
    va_list args;
    va_start(args, msg);
    
    printf("REDIS PANIC: ");
    if (file && line > 0) {
        printf("%s:%d ", file, line);
    }
    if (msg) {
        vprintf(msg, args);
    }
    printf("\n");
    
    va_end(args);
    
    /* In WASM, we don't want to completely abort the runtime
     * Instead, throw a JavaScript error that can be caught */
    EM_ASM({
        throw new Error("Redis server panic: " + UTF8ToString($0));
    }, msg ? msg : "unknown error");
}

/* Additional missing system call stubs */
void serverPanic(const char *msg, ...) {
    va_list args;
    va_start(args, msg);
    _serverPanic(__FILE__, __LINE__, msg, args);
    va_end(args);
}

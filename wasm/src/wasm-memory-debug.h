#ifndef WASM_MEMORY_DEBUG_H
#define WASM_MEMORY_DEBUG_H

#include "server.h"
#include <stdbool.h>
#include <stdint.h>
#include <stdio.h>
#include <time.h>

/* Debug configuration constants */
#define WASM_MAX_VIOLATIONS 1000
#define WASM_MAX_STACK_DEPTH 20
#define WASM_MEMORY_MIN_ADDR 0x1000        /* Minimum valid WASM memory address */
#define WASM_MEMORY_MAX_ADDR 0x80000000    /* Maximum valid WASM memory address (2GB) */
#define WASM_MEMORY_ALIGNMENT 8             /* WASM memory alignment requirement */

/* Memory violation record */
typedef struct wasmMemoryViolation {
    void *ptr;
    size_t size;
    time_t timestamp;
    int line;
    char operation[32];
    char function[128];
    char stack_trace[1024];
} wasmMemoryViolation;

/* Debug configuration */
typedef struct wasmMemoryDebugConfig {
    bool enabled;
    bool verbose_logging;
    bool bounds_checking;
    bool stack_traces;
    bool violation_detection;
    bool function_tracing;
    FILE *log_file;
} wasmMemoryDebugConfig;

/* Debug state tracking */
typedef struct wasmMemoryDebugState {
    bool enabled;
    time_t start_time;
    unsigned long log_entries;
    unsigned long function_calls;
    unsigned long allocations;
    unsigned long frees;
    unsigned long allocated_bytes;
    unsigned long allocation_failures;
    unsigned long objects_created;
    unsigned long db_lookups;
    unsigned long db_additions;
    unsigned long hash_operations;
    unsigned long violations;
    const char *current_file;
    int current_line;
} wasmMemoryDebugState;

/* ========== Core Debug Functions ========== */

void wasm_memory_debug_init(void);
void wasm_memory_debug_cleanup(void);
void wasm_memory_debug_enable(bool enable);
void wasm_memory_debug_config(wasmMemoryDebugConfig *config);

/* ========== Logging Functions ========== */

void wasm_debug_log(const char *level, const char *function, int line, const char *format, ...);
void wasm_debug_log_memory_access(void *ptr, size_t size, const char *operation, const char *function, int line);
void wasm_debug_log_function_entry(const char *function, const char *args);
void wasm_debug_log_function_exit(const char *function, const char *result);

/* ========== Memory Bounds Checking ========== */

bool wasm_memory_validate_access(void *ptr, size_t size);
bool wasm_memory_validate_pointer(void *ptr);
void wasm_memory_record_violation(void *ptr, size_t size, const char *operation, const char *function, int line);

/* ========== Stack Trace Capture ========== */

void wasm_memory_capture_stack_trace(char *buffer, int max_depth);

/* ========== Redis Function Wrappers with Debug ========== */

void* wasm_debug_zmalloc(size_t size, const char *file, int line);
void wasm_debug_zfree(void *ptr, const char *file, int line);
robj* wasm_debug_createStringObject(const char *ptr, size_t len, const char *file, int line);
robj* wasm_debug_dbFind(redisDb *db, robj *key, const char *file, int line);
int wasm_debug_dbAdd(redisDb *db, robj *key, robj *val, const char *file, int line);

/* Hash function wrappers */
robj* wasm_debug_createHashObject(const char *file, int line);
int wasm_debug_hashTypeSet(redisDb *db, robj *o, sds field, sds value, int flags, const char *file, int line);

/* ========== Diagnostic Functions ========== */

void wasm_memory_debug_print_stats(void);
void wasm_memory_debug_print_violations(void);
void wasm_memory_debug_print_report(void);

/* ========== Debug Helper Functions ========== */

void wasm_debug_set_file_line(const char *file, int line);

/* ========== Debug Macros ========== */

#ifdef WASM_MEMORY_DEBUG

/* Enable debug wrappers for Redis functions */
#define DEBUG_ZMALLOC(size) wasm_debug_zmalloc(size, __FILE__, __LINE__)
#define DEBUG_ZFREE(ptr) wasm_debug_zfree(ptr, __FILE__, __LINE__)
#define DEBUG_CREATE_STRING_OBJECT(ptr, len) wasm_debug_createStringObject(ptr, len, __FILE__, __LINE__)
#define DEBUG_DB_FIND(db, key) wasm_debug_dbFind(db, key, __FILE__, __LINE__)
#define DEBUG_DB_ADD(db, key, val) wasm_debug_dbAdd(db, key, val, __FILE__, __LINE__)
#define DEBUG_CREATE_HASH_OBJECT() wasm_debug_createHashObject(__FILE__, __LINE__)
#define DEBUG_HASH_TYPE_SET(db, o, field, value, flags) wasm_debug_hashTypeSet(db, o, field, value, flags, __FILE__, __LINE__)

/* Memory access logging */
#define DEBUG_LOG_READ(ptr, size) wasm_debug_log_memory_access(ptr, size, "READ", __FILE__, __LINE__)
#define DEBUG_LOG_WRITE(ptr, size) wasm_debug_log_memory_access(ptr, size, "WRITE", __FILE__, __LINE__)

/* Function tracing */
#define DEBUG_FUNC_ENTER(func, args) wasm_debug_log_function_entry(func, args)
#define DEBUG_FUNC_EXIT(func, result) wasm_debug_log_function_exit(func, result)

/* General debug logging */
#define DEBUG_LOG(level, format, ...) wasm_debug_log(level, __FUNCTION__, __LINE__, format, ##__VA_ARGS__)
#define DEBUG_LOG_ERROR(format, ...) wasm_debug_log("ERROR", __FUNCTION__, __LINE__, format, ##__VA_ARGS__)
#define DEBUG_LOG_WARN(format, ...) wasm_debug_log("WARN", __FUNCTION__, __LINE__, format, ##__VA_ARGS__)
#define DEBUG_LOG_INFO(format, ...) wasm_debug_log("INFO", __FUNCTION__, __LINE__, format, ##__VA_ARGS__)

/* Memory validation */
#define DEBUG_VALIDATE_PTR(ptr) \
    do { \
        if (!wasm_memory_validate_pointer(ptr)) { \
            wasm_memory_record_violation(ptr, 0, "VALIDATE", __FILE__, __LINE__); \
        } \
    } while(0)

#define DEBUG_VALIDATE_ACCESS(ptr, size) \
    do { \
        if (!wasm_memory_validate_access(ptr, size)) { \
            wasm_memory_record_violation(ptr, size, "ACCESS", __FILE__, __LINE__); \
        } \
    } while(0)

#else

/* Debug macros disabled - fall back to normal functions */
#define DEBUG_ZMALLOC(size) zmalloc(size)
#define DEBUG_ZFREE(ptr) zfree(ptr)
#define DEBUG_CREATE_STRING_OBJECT(ptr, len) createStringObject(ptr, len)
#define DEBUG_DB_FIND(db, key) dbFind(db, key)
#define DEBUG_DB_ADD(db, key, val) dbAdd(db, key, val)
#define DEBUG_CREATE_HASH_OBJECT() createHashObject()
#define DEBUG_HASH_TYPE_SET(db, o, field, value, flags) hashTypeSet(db, o, field, value, flags)

#define DEBUG_LOG_READ(ptr, size)
#define DEBUG_LOG_WRITE(ptr, size)
#define DEBUG_FUNC_ENTER(func, args)
#define DEBUG_FUNC_EXIT(func, result)
#define DEBUG_LOG(level, format, ...)
#define DEBUG_LOG_ERROR(format, ...)
#define DEBUG_LOG_WARN(format, ...)
#define DEBUG_LOG_INFO(format, ...)
#define DEBUG_VALIDATE_PTR(ptr)
#define DEBUG_VALIDATE_ACCESS(ptr, size)

#endif /* WASM_MEMORY_DEBUG */

/* ========== Always-available debug functions ========== */

/* These functions are always available regardless of debug mode */
void wasm_debug_dump_object_info(robj *obj);
void wasm_debug_dump_db_info(redisDb *db);
void wasm_debug_dump_memory_layout(void *ptr, size_t size);

#endif /* WASM_MEMORY_DEBUG_H */
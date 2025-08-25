/*
 * Redis WASM Memory Debug Infrastructure
 * 
 * Enhanced debugging and diagnostics for memory access violations in Redis WASM.
 * Provides detailed memory access logging, bounds checking, and stack traces.
 */

#include "wasm-memory-debug.h"
#include "wasm-memory-management.h"
#include "server.h"
#include "zmalloc.h"
#include <emscripten.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>
#include <stdarg.h>
#include <time.h>

/* Global debug state */
static wasmMemoryDebugState g_debug_state = {0};

/* Memory access violation tracking */
static wasmMemoryViolation g_violations[WASM_MAX_VIOLATIONS];
static int g_violation_count = 0;

/* Debug configuration */
static wasmMemoryDebugConfig g_debug_config = {
    .enabled = 1,
    .verbose_logging = 1,
    .bounds_checking = 1,
    .stack_traces = 1,
    .violation_detection = 1,
    .function_tracing = 1,
    .log_file = NULL
};

/* ========== Core Debug Infrastructure ========== */

void wasm_memory_debug_init(void) {
    memset(&g_debug_state, 0, sizeof(wasmMemoryDebugState));
    memset(g_violations, 0, sizeof(g_violations));
    g_violation_count = 0;
    
    g_debug_state.enabled = g_debug_config.enabled;
    g_debug_state.start_time = time(NULL);
    
    printf("[WASM Debug] Memory debug infrastructure initialized\n");
    printf("[WASM Debug] Bounds checking: %s\n", g_debug_config.bounds_checking ? "ON" : "OFF");
    printf("[WASM Debug] Stack traces: %s\n", g_debug_config.stack_traces ? "ON" : "OFF");
    printf("[WASM Debug] Function tracing: %s\n", g_debug_config.function_tracing ? "ON" : "OFF");
}

void wasm_memory_debug_cleanup(void) {
    if (g_debug_state.enabled) {
        wasm_memory_debug_print_report();
    }
    
    if (g_debug_config.log_file) {
        fclose(g_debug_config.log_file);
        g_debug_config.log_file = NULL;
    }
    
    memset(&g_debug_state, 0, sizeof(wasmMemoryDebugState));
    printf("[WASM Debug] Memory debug infrastructure cleaned up\n");
}

void wasm_memory_debug_enable(bool enable) {
    g_debug_config.enabled = enable;
    g_debug_state.enabled = enable;
    printf("[WASM Debug] Debug mode %s\n", enable ? "ENABLED" : "DISABLED");
}

void wasm_memory_debug_config(wasmMemoryDebugConfig *config) {
    if (config) {
        g_debug_config = *config;
        g_debug_state.enabled = g_debug_config.enabled;
        printf("[WASM Debug] Configuration updated\n");
    }
}

/* ========== Logging Functions ========== */

void wasm_debug_log(const char *level, const char *function, int line, const char *format, ...) {
    if (!g_debug_state.enabled) return;
    
    char timestamp[32];
    time_t now = time(NULL);
    strftime(timestamp, sizeof(timestamp), "%H:%M:%S", localtime(&now));
    
    FILE *output = g_debug_config.log_file ? g_debug_config.log_file : stdout;
    
    fprintf(output, "[%s] [%s] %s:%d - ", timestamp, level, function, line);
    
    va_list args;
    va_start(args, format);
    vfprintf(output, format, args);
    va_end(args);
    
    fprintf(output, "\n");
    fflush(output);
    
    g_debug_state.log_entries++;
}

void wasm_debug_log_memory_access(void *ptr, size_t size, const char *operation, const char *function, int line) {
    if (!g_debug_config.bounds_checking) return;
    
    bool is_valid = wasm_memory_validate_access(ptr, size);
    const char *status = is_valid ? "VALID" : "INVALID";
    
    wasm_debug_log("MEM", function, line, 
                  "%s access: ptr=%p, size=%zu, status=%s",
                  operation, ptr, size, status);
    
    if (!is_valid) {
        wasm_memory_record_violation(ptr, size, operation, function, line);
    }
}

void wasm_debug_log_function_entry(const char *function, const char *args) {
    if (!g_debug_config.function_tracing) return;
    
    wasm_debug_log("FUNC", function, 0, "ENTER %s", args ? args : "()");
    g_debug_state.function_calls++;
}

void wasm_debug_log_function_exit(const char *function, const char *result) {
    if (!g_debug_config.function_tracing) return;
    
    wasm_debug_log("FUNC", function, 0, "EXIT %s", result ? result : "void");
}

/* ========== Memory Bounds Checking ========== */

bool wasm_memory_validate_access(void *ptr, size_t size) {
    if (!ptr || size == 0) {
        return false;
    }
    
    uintptr_t addr = (uintptr_t)ptr;
    uintptr_t end_addr = addr + size;
    
    /* Basic WASM memory bounds checking */
    /* In WASM, memory is linear starting from 0 */
    if (addr < WASM_MEMORY_MIN_ADDR || end_addr > WASM_MEMORY_MAX_ADDR) {
        return false;
    }
    
    /* Check for overflow */
    if (end_addr < addr) {
        return false;
    }
    
    /* Additional alignment checks for WASM */
    if ((addr & (WASM_MEMORY_ALIGNMENT - 1)) != 0) {
        return false;
    }
    
    return true;
}

bool wasm_memory_validate_pointer(void *ptr) {
    if (!ptr) return false;
    
    uintptr_t addr = (uintptr_t)ptr;
    
    /* Basic pointer validation for WASM */
    if (addr < WASM_MEMORY_MIN_ADDR || addr > WASM_MEMORY_MAX_ADDR) {
        return false;
    }
    
    /* Check alignment */
    if ((addr & (WASM_MEMORY_ALIGNMENT - 1)) != 0) {
        return false;
    }
    
    return true;
}

void wasm_memory_record_violation(void *ptr, size_t size, const char *operation, const char *function, int line) {
    if (g_violation_count >= WASM_MAX_VIOLATIONS) {
        printf("[WASM Debug] WARNING: Maximum violations reached, dropping new violations\n");
        return;
    }
    
    wasmMemoryViolation *violation = &g_violations[g_violation_count++];
    
    violation->ptr = ptr;
    violation->size = size;
    violation->timestamp = time(NULL);
    violation->line = line;
    
    strncpy(violation->operation, operation ? operation : "unknown", sizeof(violation->operation) - 1);
    strncpy(violation->function, function ? function : "unknown", sizeof(violation->function) - 1);
    
    /* Get stack trace if enabled */
    if (g_debug_config.stack_traces) {
        wasm_memory_capture_stack_trace(violation->stack_trace, WASM_MAX_STACK_DEPTH);
    }
    
    g_debug_state.violations++;
    
    printf("[WASM Debug] 🚨 MEMORY VIOLATION #%d: %s in %s:%d\n", 
           g_violation_count, operation, function, line);
    printf("[WASM Debug]    ptr=%p, size=%zu\n", ptr, size);
    
    if (g_debug_config.stack_traces && violation->stack_trace[0]) {
        printf("[WASM Debug]    Stack trace: %s\n", violation->stack_trace);
    }
}

/* ========== Stack Trace Capture ========== */

void wasm_memory_capture_stack_trace(char *buffer, int max_depth) {
    if (!buffer) return;
    
    buffer[0] = '\0';
    
#ifdef __EMSCRIPTEN__
    /* Use Emscripten's stack trace functionality */
    EM_ASM({
        var trace = new Error().stack;
        if (trace) {
            var lines = trace.split('\n').slice(1, $1 + 1); // Skip first line, limit depth
            var formatted = lines.map(function(line, i) {
                return '  #' + i + ' ' + line.trim();
            }).join('\n');
            
            var len = lengthBytesUTF8(formatted);
            if (len < 1024) { // Buffer size check
                stringToUTF8(formatted, $0, 1024);
            }
        }
    }, buffer, max_depth);
#else
    /* Fallback for non-Emscripten builds */
    strncpy(buffer, "Stack trace not available", 1023);
#endif
}

/* ========== Redis Function Wrappers ========== */

void* wasm_debug_zmalloc(size_t size, const char *file, int line) {
    wasm_debug_log("ALLOC", file, line, "zmalloc(%zu)", size);
    
    void *ptr = zmalloc(size);
    
    if (ptr) {
        wasm_debug_log_memory_access(ptr, size, "ALLOC", file, line);
        g_debug_state.allocations++;
        g_debug_state.allocated_bytes += size;
    } else {
        wasm_debug_log("ERROR", file, line, "zmalloc(%zu) failed", size);
        g_debug_state.allocation_failures++;
    }
    
    return ptr;
}

void wasm_debug_zfree(void *ptr, const char *file, int line) {
    if (!ptr) return;
    
    wasm_debug_log("FREE", file, line, "zfree(%p)", ptr);
    
    if (!wasm_memory_validate_pointer(ptr)) {
        wasm_memory_record_violation(ptr, 0, "FREE", file, line);
    }
    
    zfree(ptr);
    g_debug_state.frees++;
}

robj* wasm_debug_createStringObject(const char *ptr, size_t len, const char *file, int line) {
    wasm_debug_log_function_entry("createStringObject", NULL);
    
    if (ptr && !wasm_memory_validate_access((void*)ptr, len)) {
        wasm_memory_record_violation((void*)ptr, len, "READ", file, line);
    }
    
    robj *obj = createStringObject(ptr, len);
    
    wasm_debug_log_function_exit("createStringObject", obj ? "success" : "failed");
    
    if (obj) {
        g_debug_state.objects_created++;
    }
    
    return obj;
}

robj* wasm_debug_dbFind(redisDb *db, robj *key, const char *file, int line) {
    wasm_debug_log_function_entry("dbFind", NULL);
    
    if (!db || !key) {
        wasm_debug_log("ERROR", file, line, "dbFind: null parameters db=%p, key=%p", db, key);
        return NULL;
    }
    
    if (!wasm_memory_validate_pointer(db)) {
        wasm_memory_record_violation(db, sizeof(redisDb), "READ", file, line);
    }
    
    if (!wasm_memory_validate_pointer(key)) {
        wasm_memory_record_violation(key, sizeof(robj), "READ", file, line);
    }
    
    /* Convert robj key to sds for dbFind */
    sds key_sds = (sds)key->ptr;
    DEBUG_LOG_INFO("dbFind: calling with key_sds=%p ('%.*s')", key_sds, (int)sdslen(key_sds), key_sds);
    
    /* Dump database state before dbFind */
    if (g_debug_config.verbose_logging) {
        wasm_debug_dump_db_info(db);
    }
    
    kvobj *kvo = dbFind(db, key_sds);
    
    DEBUG_LOG_INFO("dbFind: returned kvo=%p", kvo);
    
    /* Convert kvobj back to robj */
    robj *result = kvo ? (robj*)kvo : NULL;
    
    wasm_debug_log_function_exit("dbFind", result ? "found" : "not_found");
    g_debug_state.db_lookups++;
    
    return result;
}

int wasm_debug_dbAdd(redisDb *db, robj *key, robj *val, const char *file, int line) {
    wasm_debug_log_function_entry("dbAdd", NULL);
    
    if (!db || !key || !val) {
        wasm_debug_log("ERROR", file, line, "dbAdd: null parameters db=%p, key=%p, val=%p", db, key, val);
        return C_ERR;
    }
    
    if (!wasm_memory_validate_pointer(db)) {
        wasm_memory_record_violation(db, sizeof(redisDb), "WRITE", file, line);
    }
    
    if (!wasm_memory_validate_pointer(key)) {
        wasm_memory_record_violation(key, sizeof(robj), "READ", file, line);
    }
    
    if (!wasm_memory_validate_pointer(val)) {
        wasm_memory_record_violation(val, sizeof(robj), "READ", file, line);
    }
    
    /* dbAdd expects robj** as third parameter */
    kvobj *kvo = dbAdd(db, key, &val);
    int result = kvo ? C_OK : C_ERR;
    
    wasm_debug_log_function_exit("dbAdd", result == C_OK ? "success" : "failed");
    
    if (result == C_OK) {
        g_debug_state.db_additions++;
    }
    
    return result;
}

/* ========== Hash Function Wrappers ========== */

robj* wasm_debug_createHashObject(const char *file, int line) {
    wasm_debug_log_function_entry("createHashObject", NULL);
    
    robj *obj = createHashObject();
    
    wasm_debug_log_function_exit("createHashObject", obj ? "success" : "failed");
    
    if (obj) {
        g_debug_state.objects_created++;
    }
    
    return obj;
}

int wasm_debug_hashTypeSet(redisDb *db, robj *o, sds field, sds value, int flags, const char *file, int line) {
    wasm_debug_log_function_entry("hashTypeSet", NULL);
    
    if (!o || !field || !value) {
        wasm_debug_log("ERROR", file, line, "hashTypeSet: null parameters o=%p, field=%p, value=%p", o, field, value);
        return C_ERR;
    }
    
    if (!wasm_memory_validate_pointer(o)) {
        wasm_memory_record_violation(o, sizeof(robj), "WRITE", file, line);
    }
    
    size_t field_len = sdslen(field);
    size_t value_len = sdslen(value);
    
    if (!wasm_memory_validate_access(field, field_len)) {
        wasm_memory_record_violation(field, field_len, "READ", file, line);
    }
    
    if (!wasm_memory_validate_access(value, value_len)) {
        wasm_memory_record_violation(value, value_len, "READ", file, line);
    }
    
    int result = hashTypeSet(db, o, field, value, flags);
    
    wasm_debug_log_function_exit("hashTypeSet", result == 1 ? "new_field" : "updated");
    g_debug_state.hash_operations++;
    
    return result;
}

/* ========== Diagnostic Functions ========== */

void wasm_memory_debug_print_stats(void) {
    printf("\n=== WASM Memory Debug Statistics ===\n");
    printf("Debug enabled: %s\n", g_debug_state.enabled ? "YES" : "NO");
    printf("Uptime: %lld seconds\n", (long long)(time(NULL) - g_debug_state.start_time));
    printf("Log entries: %lu\n", g_debug_state.log_entries);
    printf("Function calls: %lu\n", g_debug_state.function_calls);
    printf("Memory allocations: %lu\n", g_debug_state.allocations);
    printf("Memory frees: %lu\n", g_debug_state.frees);
    printf("Allocated bytes: %lu\n", g_debug_state.allocated_bytes);
    printf("Allocation failures: %lu\n", g_debug_state.allocation_failures);
    printf("Objects created: %lu\n", g_debug_state.objects_created);
    printf("DB lookups: %lu\n", g_debug_state.db_lookups);
    printf("DB additions: %lu\n", g_debug_state.db_additions);
    printf("Hash operations: %lu\n", g_debug_state.hash_operations);
    printf("Memory violations: %lu\n", g_debug_state.violations);
    printf("=====================================\n");
}

void wasm_memory_debug_print_violations(void) {
    printf("\n=== WASM Memory Violations Report ===\n");
    printf("Total violations: %d\n", g_violation_count);
    
    for (int i = 0; i < g_violation_count; i++) {
        wasmMemoryViolation *v = &g_violations[i];
        
        printf("\nViolation #%d:\n", i + 1);
        printf("  Operation: %s\n", v->operation);
        printf("  Function: %s:%d\n", v->function, v->line);
        printf("  Address: %p\n", v->ptr);
        printf("  Size: %zu bytes\n", v->size);
        
        char time_str[32];
        strftime(time_str, sizeof(time_str), "%H:%M:%S", localtime(&v->timestamp));
        printf("  Time: %s\n", time_str);
        
        if (v->stack_trace[0]) {
            printf("  Stack trace:\n%s\n", v->stack_trace);
        }
    }
    printf("====================================\n");
}

void wasm_memory_debug_print_report(void) {
    wasm_memory_debug_print_stats();
    
    if (g_violation_count > 0) {
        wasm_memory_debug_print_violations();
    }
    
    printf("\n=== Memory Debug Summary ===\n");
    printf("Issues found: %s\n", g_violation_count > 0 ? "YES" : "NO");
    
    if (g_violation_count > 0) {
        printf("🚨 %d memory violations detected!\n", g_violation_count);
        printf("Most common violation: ");
        
        /* Find most common operation */
        int max_count = 0;
        char most_common[64] = {0};
        
        for (int i = 0; i < g_violation_count; i++) {
            int count = 0;
            for (int j = 0; j < g_violation_count; j++) {
                if (strcmp(g_violations[i].operation, g_violations[j].operation) == 0) {
                    count++;
                }
            }
            if (count > max_count) {
                max_count = count;
                strncpy(most_common, g_violations[i].operation, sizeof(most_common) - 1);
            }
        }
        
        printf("%s (%d occurrences)\n", most_common, max_count);
    } else {
        printf("✅ No memory violations detected\n");
    }
    printf("===========================\n");
}

/* ========== Debug Macros Implementation ========== */

void wasm_debug_set_file_line(const char *file, int line) {
    g_debug_state.current_file = file;
    g_debug_state.current_line = line;
}

/* ========== Always-available debug functions ========== */

void wasm_debug_dump_object_info(robj *obj) {
    if (!obj) {
        printf("[WASM Debug] Object: NULL\n");
        return;
    }
    
    printf("[WASM Debug] Object Info:\n");
    printf("  ptr: %p\n", obj);
    printf("  type: %d\n", obj->type);
    printf("  encoding: %d\n", obj->encoding);
    printf("  lru: %u\n", obj->lru);
    printf("  refcount: %d\n", obj->refcount);
    printf("  ptr (data): %p\n", obj->ptr);
    
    if (obj->ptr && obj->type == OBJ_STRING) {
        sds str = (sds)obj->ptr;
        size_t len = sdslen(str);
        printf("  string data: '%.*s' (len=%zu)\n", (int)(len > 50 ? 50 : len), str, len);
    }
}

void wasm_debug_dump_db_info(redisDb *db) {
    if (!db) {
        printf("[WASM Debug] Database: NULL\n");
        return;
    }
    
    printf("[WASM Debug] Database Info:\n");
    printf("  ptr: %p\n", db);
    printf("  id: %d\n", db->id);
    printf("  keys kvstore: %p\n", db->keys);
    printf("  expires kvstore: %p\n", db->expires);
    
    if (db->keys) {
        printf("  keys size: %llu\n", kvstoreSize(db->keys));
        printf("  keys dict count: %d\n", kvstoreNumDicts(db->keys));
        
        /* Check first few dictionaries */
        for (int i = 0; i < 3 && i < kvstoreNumDicts(db->keys); i++) {
            dict *d = kvstoreGetDict(db->keys, i);
            printf("    dict[%d]: %p\n", i, d);
            if (d) {
                printf("      size: %lu\n", dictSize(d));
                printf("      ht_table[0]: %p\n", d->ht_table[0]);
                printf("      ht_table[1]: %p\n", d->ht_table[1]);
                printf("      ht_size_exp[0]: %d\n", d->ht_size_exp[0]);
                printf("      ht_size_exp[1]: %d\n", d->ht_size_exp[1]);
                printf("      ht_used[0]: %lu\n", d->ht_used[0]);
                printf("      ht_used[1]: %lu\n", d->ht_used[1]);
                printf("      rehashidx: %ld\n", d->rehashidx);
            }
        }
    }
}

void wasm_debug_dump_memory_layout(void *ptr, size_t size) {
    if (!ptr) {
        printf("[WASM Debug] Memory: NULL\n");
        return;
    }
    
    printf("[WASM Debug] Memory Layout at %p (size=%zu):\n", ptr, size);
    
    uintptr_t addr = (uintptr_t)ptr;
    printf("  Address: 0x%lx\n", (unsigned long)addr);
    printf("  Alignment: %s (addr & 7 = %lu)\n", 
           (addr & 7) == 0 ? "OK" : "MISALIGNED", (unsigned long)(addr & 7));
    printf("  In WASM bounds: %s\n",
           (addr >= WASM_MEMORY_MIN_ADDR && addr < WASM_MEMORY_MAX_ADDR) ? "YES" : "NO");
    
    /* Dump first few bytes */
    size_t dump_size = size > 64 ? 64 : size;
    printf("  Bytes: ");
    for (size_t i = 0; i < dump_size; i++) {
        printf("%02x ", ((unsigned char*)ptr)[i]);
        if (i % 16 == 15) printf("\n         ");
    }
    printf("\n");
}
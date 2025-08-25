#ifndef REDIS_WASM_CONFIG_H
#define REDIS_WASM_CONFIG_H

/* WASM-specific configuration */
#define REDIS_WASM 1
#define REDIS_WASM_BUILD 1

/* Enable memory debugging for diagnostic analysis */
#define WASM_MEMORY_DEBUG 1
#define NO_DAEMONIZE 1
#define NO_SENTINEL 1
#define NO_CLUSTER 1
#define NO_REPLICATION 1
#define NO_AOF 1
#define NO_RDB 1
#define HAVE_BACKTRACE 0
#define HAVE_SETPROCTITLE 0

/* Disable Lua scripting */
#define NO_LUA 1
#define USE_SCRIPT 0
#define NO_SCRIPT 1

/* Prevent macro redefinition warnings by undefining before including any Redis headers */
#ifdef _BSD_SOURCE
#undef _BSD_SOURCE
#endif
#ifdef _XOPEN_SOURCE
#undef _XOPEN_SOURCE
#endif

/* Note: These will be redefined after Redis headers are processed */
#ifdef CONFIG_BINDADDR_MAX
#undef CONFIG_BINDADDR_MAX
#endif
#ifdef CONFIG_DEFAULT_HZ
#undef CONFIG_DEFAULT_HZ
#endif

/* Memory limits for browser environment */
#define DEFAULT_WASM_MEMORY_LIMIT (512*1024*1024)  /* 512MB default limit */
#define WASM_MAX_MEMORY_LIMIT (2*1024*1024*1024)   /* 2GB maximum */

/* Enable WASM memory management system */
#define REDIS_WASM_MEMORY_OVERRIDE 1

/* Disable features not available in WASM */
#define HAVE_PROC_STAT 0
#define HAVE_PROC_MAPS 0
#define HAVE_PROC_SMAPS 0
#define HAVE_EPOLL 0
#define HAVE_KQUEUE 0
#define HAVE_EVPORT 0

/* Disable system features not available in WASM */
#define NO_SIGNALS 1
#define NO_SETRLIMIT 1
#define NO_SYSLOG 1
/* #define HAVE_MALLOC_SIZE - not available in WASM */
#define HAVE_SETPROCTITLE 0

/* Memory allocation compatibility - let zmalloc.c handle this internally */

/* Use browser-compatible alternatives */
#define USE_WASM_EVENT_LOOP 1
#define USE_INDEXEDDB_PERSISTENCE 1

/* Function attribute for WASM exports */
#include <emscripten.h>
#define WASM_EXPORT EMSCRIPTEN_KEEPALIVE

/* Standard library includes for WASM */
#include <stdlib.h>
#include <time.h>
#include <sys/time.h>

/* Provide missing function declarations */
long random(void);
void srandom(unsigned int seed);

/* WASM timezone compatibility */
#ifndef _STRUCT_TIMEZONE_DEFINED
#define _STRUCT_TIMEZONE_DEFINED
struct timezone {
    int tz_minuteswest;
    int tz_dsttime;
};
#endif

/* WASM-specific compatibility defines for missing structure members */
/* These members don't exist in current Redis but WASM code expects them */
#define REDIS_WASM_STRUCT_COMPAT 1

/* Forward declarations for compatibility */
struct redisDb;
struct client;

/* Compatibility macros for missing redisDb members */
#define WASM_DB_DEFRAG_LATER_FIELD(db) ((list*)NULL)
#define WASM_DB_DICT_PENDING_REHASH_FIELD(db) ((dict*)NULL) 
#define WASM_DB_KEYPAT_PENDING_REHASH_FIELD(db) ((dict*)NULL)

/* Compatibility macros for missing client members */
#define WASM_CLIENT_FD_FIELD(c) (-1)

/* Function name mapping for kvstore and ebuckets */
#define kvstoreFree kvstoreRelease
#define ebFree(eb) /* ebuckets are stack allocated, no explicit free needed */

/* dictEntry size compatibility - use estimated size since it's opaque */
#define WASM_DICTENTRY_SIZE 32  /* Estimated size of dictEntry structure */

/* WASM-specific macros */
#define WASM_SHARED_OBJECTS_SIZE 128
#define WASM_CLIENT_REPLY_BUFFER_SIZE (16*1024)

/* Disable threading for WASM single-threaded environment */
#define REDIS_THREAD_SAFE 0

/* WASM-specific configuration overrides that will replace Redis defaults 
 * The redefinition warnings for CONFIG_DEFAULT_HZ and CONFIG_BINDADDR_MAX are expected
 * and safe - these are intentional overrides for browser environment constraints */

/* WASM overrides applied after Redis headers */
#ifdef CONFIG_DEFAULT_HZ
#undef CONFIG_DEFAULT_HZ
#endif
#define CONFIG_DEFAULT_HZ 5  /* Lower frequency for browser environment */

#ifdef CONFIG_BINDADDR_MAX
#undef CONFIG_BINDADDR_MAX  
#endif
#define CONFIG_BINDADDR_MAX 1  /* Single bind address for WASM */

#endif /* REDIS_WASM_CONFIG_H */
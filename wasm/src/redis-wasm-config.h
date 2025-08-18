#ifndef REDIS_WASM_CONFIG_H
#define REDIS_WASM_CONFIG_H

/* WASM-specific configuration */
#define REDIS_WASM 1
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

/* Prevent macro redefinition warnings */
#ifdef _BSD_SOURCE
#undef _BSD_SOURCE
#endif
#ifdef _XOPEN_SOURCE
#undef _XOPEN_SOURCE
#endif
#ifdef CONFIG_BINDADDR_MAX
#undef CONFIG_BINDADDR_MAX
#endif
#ifdef CONFIG_DEFAULT_HZ
#undef CONFIG_DEFAULT_HZ
#endif

/* Memory limits for browser environment */
#define DEFAULT_WASM_MEMORY_LIMIT (512*1024*1024)  /* 512MB default limit */
#define WASM_MAX_MEMORY_LIMIT (2*1024*1024*1024)   /* 2GB maximum */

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

/* WASM-specific macros */
#define WASM_SHARED_OBJECTS_SIZE 128
#define WASM_CLIENT_REPLY_BUFFER_SIZE (16*1024)

/* Disable threading for WASM single-threaded environment */
#define REDIS_THREAD_SAFE 0

/* Adjust default configuration for browser environment */
#define CONFIG_DEFAULT_HZ 5  /* Lower frequency for browser */
#define CONFIG_BINDADDR_MAX 1  /* Single bind address */

#endif /* REDIS_WASM_CONFIG_H */
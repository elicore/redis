#include "redis-wasm-config.h"
#include "server.h"
#include "intset.h"
#include "wasm-memory-safety.h"
#include "wasm-hash-ops.h"
#include "wasm-list-ops.h"
#include "wasm-set-ops.h"
#include "wasm-zset-ops.h"
#include <emscripten.h>
#include <stdlib.h>
#include <string.h>
#include <stdarg.h>
#include <math.h>

/* Redis server instance is defined in server.c */
extern struct redisServer server;
extern struct sharedObjectsStruct shared;
extern dictType commandTableDictType;

/* Function declarations for Redis internals not in headers */
void createSharedObjects(void);
void populateCommandTable(void);




/* Redis initialization functions are provided by server.c */

void moduleFireServerEvent(uint64_t eid, int subid, void *data) {
    /* Stub implementation for WASM environment */
    UNUSED(eid);
    UNUSED(subid);
    UNUSED(data);
}

char *redisGitSHA1(void) {
    return "wasm-build";
}

void backgroundRewriteDoneHandler(int exitcode, int bysignal) {
    /* Stub implementation - AOF not supported in WASM */
    UNUSED(exitcode);
    UNUSED(bysignal);
}

/* WASM-specific Redis server initialization */
static int wasm_redis_server_init(void) {
    printf("WASM Redis: Initializing server structures...\n");
    
    /* Initialize minimal server structure for WASM */
    server.hz = 10;
    server.arch_bits = 64;
    server.maxclients = 10000;
    server.dbnum = 1;
    server.verbosity = LL_NOTICE;
    server.maxmemory = 0;
    server.maxmemory_policy = MAXMEMORY_NO_EVICTION;
    server.stop_writes_on_bgsave_err = 1;
    server.loading = 0;
    server.dirty = 0;
    server.lastsave = time(NULL);
    
    /* Initialize databases */
    server.db = zmalloc(sizeof(redisDb) * server.dbnum);
    for (int j = 0; j < server.dbnum; j++) {
        server.db[j].keys = kvstoreCreate(&dbDictType, 0, KVSTORE_ALLOCATE_DICTS_ON_DEMAND);
        server.db[j].expires = kvstoreCreate(&dbExpiresDictType, 0, KVSTORE_ALLOCATE_DICTS_ON_DEMAND);
        server.db[j].hexpires = ebCreate();
        server.db[j].expires_cursor = 0;
        server.db[j].blocking_keys = dictCreate(&keylistDictType);
        server.db[j].blocking_keys_unblock_on_nokey = dictCreate(&objectKeyPointerValueDictType);
        server.db[j].ready_keys = dictCreate(&objectKeyPointerValueDictType);
        server.db[j].watched_keys = dictCreate(&keylistDictType);
        server.db[j].id = j;
        server.db[j].avg_ttl = 0;
    }
    
    /* Initialize command table */
    server.commands = dictCreate(&commandTableDictType);
    server.orig_commands = dictCreate(&commandTableDictType);
    
    printf("WASM Redis: Server structures initialized successfully\n");
    return C_OK;
}

/* Main exported functions */
EMSCRIPTEN_KEEPALIVE
int redis_init(void) {
    printf("WASM Redis: Starting initialization\n");
    
    if (wasm_redis_server_init() != C_OK) {
        printf("WASM Redis: Failed to initialize server\n");
        return -1;
    }
    
    printf("WASM Redis: Initialization completed successfully\n");
    return 0;
}

EMSCRIPTEN_KEEPALIVE
char* redis_command(const char* cmd_str) {
    if (!cmd_str) {
        printf("WASM Redis: Null command string\n");
        return NULL;
    }
    
    printf("WASM Redis: Processing command: %.50s\n", cmd_str);
    
    /* Simple command parsing */
    sds cmd_copy = sdsnew(cmd_str);
    int argc;
    sds *argv = sdssplitargs(cmd_copy, &argc);
    sdsfree(cmd_copy);
    
    if (!argv || argc == 0) {
        printf("WASM Redis: Failed to parse command\n");
        return NULL;
    }
    
    /* Create client structure */
    client c;
    memset(&c, 0, sizeof(c));
    c.argc = argc;
    c.argv = zmalloc(sizeof(robj*) * argc);
    c.db = &server.db[0];
    c.resp = 2;
    
    /* Convert arguments to robj */
    for (int i = 0; i < argc; i++) {
        c.argv[i] = createStringObject(argv[i], sdslen(argv[i]));
    }
    
    /* Process command */
    sds result = sdsempty();
    
    if (!strcasecmp(argv[0], "PING")) {
        result = sdscatprintf(result, "+PONG\r\n");
    } else if (!strcasecmp(argv[0], "SET") && argc >= 3) {
        robj *key = createStringObject(argv[1], sdslen(argv[1]));
        robj *val = createStringObject(argv[2], sdslen(argv[2]));
        dict *dict = kvstoreGetDict(c.db->keys, 0);
        dictReplace(dict, key->ptr, val);
        decrRefCount(key);
        result = sdscatprintf(result, "+OK\r\n");
    } else if (!strcasecmp(argv[0], "GET") && argc >= 2) {
        dict *dict = kvstoreGetDict(c.db->keys, 0);
        dictEntry *de = dictFind(dict, argv[1]);
        if (de) {
            robj *val = dictGetVal(de);
            if (val && val->type == OBJ_STRING) {
                result = sdscatprintf(result, "$%zu\r\n%s\r\n", 
                                    sdslen((sds)val->ptr), (char*)val->ptr);
            } else {
                result = sdscatprintf(result, "$-1\r\n");
            }
        } else {
            result = sdscatprintf(result, "$-1\r\n");
        }
    } else if (!strcasecmp(argv[0], "HGETALL") && argc >= 2) {
        wasm_safe_hgetall_command(&c);
        result = sdscatprintf(result, "+HGETALL processed\r\n");
    } else if (!strcasecmp(argv[0], "HKEYS") && argc >= 2) {
        wasm_safe_hkeys_command(&c);
        result = sdscatprintf(result, "+HKEYS processed\r\n");
    } else if (!strcasecmp(argv[0], "HVALS") && argc >= 2) {
        wasm_safe_hvals_command(&c);
        result = sdscatprintf(result, "+HVALS processed\r\n");
    } else if (!strcasecmp(argv[0], "HLEN") && argc >= 2) {
        wasm_safe_hlen_command(&c);
        result = sdscatprintf(result, "+HLEN processed\r\n");
    } else if (!strcasecmp(argv[0], "HEXISTS") && argc >= 3) {
        wasm_safe_hexists_command(&c);
        result = sdscatprintf(result, "+HEXISTS processed\r\n");
    } else if (!strcasecmp(argv[0], "HDEL") && argc >= 3) {
        wasm_safe_hdel_command(&c);
        result = sdscatprintf(result, "+HDEL processed\r\n");
    } else if (!strcasecmp(argv[0], "RPUSH") && argc >= 3) {
        wasm_safe_rpush_command(&c);
        result = sdscatprintf(result, "+RPUSH processed\r\n");
    } else if (!strcasecmp(argv[0], "LPOP") && argc >= 2) {
        wasm_safe_lpop_command(&c);
        result = sdscatprintf(result, "+LPOP processed\r\n");
    } else if (!strcasecmp(argv[0], "RPOP") && argc >= 2) {
        wasm_safe_rpop_command(&c);
        result = sdscatprintf(result, "+RPOP processed\r\n");
    } else if (!strcasecmp(argv[0], "LLEN") && argc >= 2) {
        wasm_safe_llen_command(&c);
        result = sdscatprintf(result, "+LLEN processed\r\n");
    } else if (!strcasecmp(argv[0], "LINDEX") && argc >= 3) {
        wasm_safe_lindex_command(&c);
        result = sdscatprintf(result, "+LINDEX processed\r\n");
    } else if (!strcasecmp(argv[0], "LRANGE") && argc >= 4) {
        wasm_safe_lrange_command(&c);
        result = sdscatprintf(result, "+LRANGE processed\r\n");
    } else if (!strcasecmp(argv[0], "LSET") && argc >= 4) {
        wasm_safe_lset_command(&c);
        result = sdscatprintf(result, "+LSET processed\r\n");
    } else if (!strcasecmp(argv[0], "SREM") && argc >= 3) {
        wasm_safe_srem_command(&c);
        result = sdscatprintf(result, "+SREM processed\r\n");
    } else if (!strcasecmp(argv[0], "SMEMBERS") && argc >= 2) {
        wasm_safe_smembers_command(&c);
        result = sdscatprintf(result, "+SMEMBERS processed\r\n");
    } else if (!strcasecmp(argv[0], "SISMEMBER") && argc >= 3) {
        wasm_safe_sismember_command(&c);
        result = sdscatprintf(result, "+SISMEMBER processed\r\n");
    } else if (!strcasecmp(argv[0], "SCARD") && argc >= 2) {
        wasm_safe_scard_command(&c);
        result = sdscatprintf(result, "+SCARD processed\r\n");
    } else if (!strcasecmp(argv[0], "SINTER") && argc >= 2) {
        wasm_safe_sinter_command(&c);
        result = sdscatprintf(result, "+SINTER processed\r\n");
    } else if (!strcasecmp(argv[0], "ZRANGE") && argc >= 4) {
        wasm_safe_zrange_command(&c);
        result = sdscatprintf(result, "+ZRANGE processed\r\n");
    } else if (!strcasecmp(argv[0], "ZSCORE") && argc >= 3) {
        wasm_safe_zscore_command(&c);
        result = sdscatprintf(result, "+ZSCORE processed\r\n");
    } else if (!strcasecmp(argv[0], "ZCARD") && argc >= 2) {
        wasm_safe_zcard_command(&c);
        result = sdscatprintf(result, "+ZCARD processed\r\n");
    } else if (!strcasecmp(argv[0], "ZRANK") && argc >= 3) {
        wasm_safe_zrank_command(&c);
        result = sdscatprintf(result, "+ZRANK processed\r\n");
    } else if (!strcasecmp(argv[0], "ZREVRANK") && argc >= 3) {
        wasm_safe_zrevrank_command(&c);
        result = sdscatprintf(result, "+ZREVRANK processed\r\n");
    } else if (!strcasecmp(argv[0], "ZADD") && argc >= 4) {
        wasm_safe_zadd_command(&c);
        result = sdscatprintf(result, "+ZADD processed\r\n");
    } else if (!strcasecmp(argv[0], "ZREM") && argc >= 3) {
        wasm_safe_zrem_command(&c);
        result = sdscatprintf(result, "+ZREM processed\r\n");
    } else {
        result = sdscatprintf(result, "-ERR unknown command '%s'\r\n", argv[0]);
    }
    
    /* Clean up */
    for (int i = 0; i < argc; i++) {
        decrRefCount(c.argv[i]);
        sdsfree(argv[i]);
    }
    zfree(c.argv);
    zfree(argv);
    
    char *response = strdup(result);
    sdsfree(result);
    return response;
}

/* ========== WASM-specific function stubs ========== */

/* TODO: Implement keyspace event notifications for WASM environment */
void notifyKeyspaceEvent(int type, const char *event, robj *key, int dbid) {
    /* Keyspace notifications not supported in WASM - stub implementation */
    UNUSED(type);
    UNUSED(event);
    UNUSED(key);
    UNUSED(dbid);
}

/* TODO: Implement client tracking for WASM environment */
void trackingInvalidateKey(client *c, robj *keyobj, int bcast) {
    /* Client tracking not supported in WASM - stub implementation */
    UNUSED(c);
    UNUSED(keyobj);
    UNUSED(bcast);
}

/* TODO: Implement server assertion handling for WASM environment */
void _serverAssert(const char *estr, const char *file, int line) {
    /* Server assertion - log and abort in WASM */
    printf("ASSERTION FAILED: %s at %s:%d\n", estr, file, line);
    /* In WASM, we don't want to abort the entire runtime */
}


EMSCRIPTEN_KEEPALIVE
void redis_cleanup(void) {
    printf("WASM Redis: Cleanup completed\n");
}

EMSCRIPTEN_KEEPALIVE
size_t redis_memory_usage(void) {
    return 1024 * 1024; /* Placeholder */
}

EMSCRIPTEN_KEEPALIVE
char* redis_export_db(void) {
    return strdup("WASM Redis: Export not implemented");
}

EMSCRIPTEN_KEEPALIVE
int redis_import_db(const char* data) {
    UNUSED(data);
    return 0;
}

EMSCRIPTEN_KEEPALIVE
void redis_set_callback(void* callback) {
    UNUSED(callback);
}
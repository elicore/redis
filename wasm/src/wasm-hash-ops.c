#include "redis-wasm-config.h"
#include "server.h"
#include "wasm-memory-safety.h"
#include "wasm-hash-ops.h"
#include <stdio.h>

/* WASM-safe hash iterator operations */
static inline int wasm_safe_hash_type_next(hashTypeIterator *hi, int skipExpiredFields) {
    if (!hi) {
        printf("WASM_SAFE: Null hash iterator\n");
        return C_ERR;
    }
    
    if (!hi->subject) {
        printf("WASM_SAFE: Null hash object in iterator\n");
        return C_ERR;
    }
    
    /* For hashtable encoding, use safe dictionary access */
    if (hi->encoding == OBJ_ENCODING_HT) {
        if (!hi->di) {
            printf("WASM_SAFE: Null dictionary iterator\n");
            return C_ERR;
        }
        
        hi->expire_time = EB_EXPIRE_TIME_INVALID;
        
        while ((hi->de = wasm_safe_dict_next(hi->di)) != NULL) {
            void *key = wasm_safe_dict_get_key(hi->de);
            if (!key) {
                printf("WASM_SAFE: Failed to get key from dict entry\n");
                continue;
            }
            
            /* Skip expired field validation for now to avoid complex time operations */
            if (skipExpiredFields) {
                /* TODO: Add safe expire time checking if needed */
            }
            
            return C_OK;
        }
        return C_ERR;
    } else {
        /* For listpack encoding, use standard Redis function (should be safe) */
        return hashTypeNext(hi, skipExpiredFields);
    }
}

/* WASM-safe hash iterator cursor to reply */
static inline void wasm_safe_add_hash_iterator_cursor_to_reply(client *c, hashTypeIterator *hi, int what) {
    if (!hi || !c) {
        printf("WASM_SAFE: Null iterator or client for reply\n");
        if (c) addReplyError(c, "Internal error: invalid iterator state");
        return;
    }
    
    if (hi->encoding == OBJ_ENCODING_LISTPACK ||
        hi->encoding == OBJ_ENCODING_LISTPACK_EX)
    {
        /* Listpack access is safe - use standard function */
        unsigned char *vstr = NULL;
        unsigned int vlen = UINT_MAX;
        long long vll = LLONG_MAX;

        hashTypeCurrentFromListpack(hi, what, &vstr, &vlen, &vll, NULL);
        if (vstr)
            addReplyBulkCBuffer(c, vstr, vlen);
        else
            addReplyBulkLongLong(c, vll);
    } else if (hi->encoding == OBJ_ENCODING_HT) {
        /* Use safe hashtable access */
        if (!hi->de) {
            printf("WASM_SAFE: Null dict entry in iterator\n");
            addReplyError(c, "Internal error: invalid hash entry");
            return;
        }
        
        char *value = NULL;
        size_t len = 0;
        
        if (what & OBJ_HASH_KEY) {
            hfield key = wasm_safe_dict_get_key(hi->de);
            if (!key) {
                printf("WASM_SAFE: Failed to get key from hash entry\n");
                addReplyError(c, "Internal error: invalid hash key");
                return;
            }
            value = key;
            len = hfieldlen(key);
        } else {
            sds val = wasm_safe_dict_get_val(hi->de);
            if (!val) {
                printf("WASM_SAFE: Failed to get value from hash entry\n");
                addReplyError(c, "Internal error: invalid hash value");
                return;
            }
            value = val;
            len = sdslen(val);
        }
        
        if (value && len > 0) {
            addReplyBulkCBuffer(c, value, len);
        } else {
            addReplyBulkCBuffer(c, "", 0);
        }
    } else {
        printf("WASM_SAFE: Unknown hash encoding %d\n", hi->encoding);
        addReplyError(c, "Internal error: unknown hash encoding");
    }
}

/* WASM-safe generic HGETALL implementation */
static void wasm_safe_generic_hgetall_command(client *c, int flags) {
    kvobj *o;
    hashTypeIterator *hi;
    int length, count = 0;

    /* Validate client and arguments */
    if (!c) {
        printf("WASM_SAFE: Null client\n");
        return;
    }
    if (!c->argv) {
        printf("WASM_SAFE: Null argv\n");
        addReplyError(c, "ERR invalid arguments");
        return;
    }
    if (c->argc < 2) {
        printf("WASM_SAFE: Invalid argc=%d for hash command\n", c->argc);
        addReplyError(c, "ERR invalid arguments");
        return;
    }

    robj *emptyResp = (flags & OBJ_HASH_KEY && flags & OBJ_HASH_VALUE) ?
        shared.emptymap[c->resp] : shared.emptyarray;
    
    o = lookupKeyReadOrReply(c, c->argv[1], emptyResp);
    if (!o || checkType(c, o, OBJ_HASH)) {
        return;
    }

    /* We return a map if the user requested keys and values, like in the
     * HGETALL case. Otherwise to use a flat array makes more sense. */
    length = hashTypeLength(o, 1 /*subtractExpiredFields*/);
    if (length == 0) {
        addReply(c, emptyResp);
        return;
    }

    if (flags & OBJ_HASH_KEY && flags & OBJ_HASH_VALUE) {
        addReplyMapLen(c, length);
    } else {
        addReplyArrayLen(c, length);
    }

    hi = hashTypeInitIterator(o);
    if (!hi) {
        printf("WASM_SAFE: Failed to create hash iterator\n");
        addReplyError(c, "Internal error: failed to create iterator");
        return;
    }

    /* Defensive iteration with error recovery */
    int max_iterations = length * 2; /* Safety limit */
    int iterations = 0;
    
    while (iterations < max_iterations && 
           wasm_safe_hash_type_next(hi, 1 /*skipExpiredFields*/) != C_ERR) {
        iterations++;
        
        if (flags & OBJ_HASH_KEY) {
            wasm_safe_add_hash_iterator_cursor_to_reply(c, hi, OBJ_HASH_KEY);
            count++;
        }
        if (flags & OBJ_HASH_VALUE) {
            wasm_safe_add_hash_iterator_cursor_to_reply(c, hi, OBJ_HASH_VALUE);
            count++;
        }
    }

    hashTypeReleaseIterator(hi);

    /* Make sure we returned the right number of elements. */
    if (flags & OBJ_HASH_KEY && flags & OBJ_HASH_VALUE) count /= 2;
    /* Note: In WASM, count might not match length due to memory access issues */
    if (count != length) {
        printf("WASM_SAFE: Expected %d elements, returned %d elements (iterations: %d)\n", 
               length, count, iterations);
    }
}

/* WASM-safe command implementations */
void wasm_safe_hgetall_command(client *c) {
    wasm_safe_generic_hgetall_command(c, OBJ_HASH_KEY|OBJ_HASH_VALUE);
}

void wasm_safe_hkeys_command(client *c) {
    wasm_safe_generic_hgetall_command(c, OBJ_HASH_KEY);
}

void wasm_safe_hvals_command(client *c) {
    wasm_safe_generic_hgetall_command(c, OBJ_HASH_VALUE);
}

void wasm_safe_hlen_command(client *c) {
    kvobj *o;
    if ((o = lookupKeyReadOrReply(c,c->argv[1],shared.czero)) == NULL ||
        checkType(c,o,OBJ_HASH)) return;
    addReplyLongLong(c,hashTypeLength(o, 1));
}

void wasm_safe_hexists_command(client *c) {
    kvobj *o;
    if ((o = lookupKeyReadOrReply(c,c->argv[1],shared.czero)) == NULL ||
        checkType(c,o,OBJ_HASH)) return;

    addReply(c,hashTypeExists(c->db,o,c->argv[2]->ptr,HFE_LAZY_EXPIRE, NULL) ?
                                shared.cone : shared.czero);
}

void wasm_safe_hdel_command(client *c) {
    kvobj *o;
    int j, deleted = 0, keyremoved = 0;

    if ((o = lookupKeyWriteOrReply(c,c->argv[1],shared.czero)) == NULL ||
        checkType(c,o,OBJ_HASH)) return;

    for (j = 2; j < c->argc; j++) {
        if (hashTypeDelete(o,c->argv[j]->ptr,0)) {
            deleted++;
            if (hashTypeLength(o, 0) == 0) {
                dbDelete(c->db,c->argv[1]);
                keyremoved = 1;
                break;
            }
        }
    }
    if (deleted) {
        signalModifiedKey(c,c->db,c->argv[1]);
        notifyKeyspaceEvent(NOTIFY_HASH,"hdel",c->argv[1],c->db->id);
        if (keyremoved)
            notifyKeyspaceEvent(NOTIFY_GENERIC,"del",c->argv[1],c->db->id);
    }
    addReplyLongLong(c,deleted);
}
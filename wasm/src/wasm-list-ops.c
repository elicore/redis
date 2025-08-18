#include "redis-wasm-config.h"
#include "server.h"
#include "wasm-memory-safety.h"
#include "wasm-list-ops.h"
#include <stdio.h>

/* WASM-safe list operations */
static void wasm_safe_add_list_range_reply(client *c, robj *o, long start, long end, int reverse) {
    long rangelen, llen = listTypeLength(o);

    /* Convert negative indexes. */
    if (start < 0) start = llen+start;
    if (end < 0) end = llen+end;
    if (start < 0) start = 0;

    /* Invariant: start >= 0, so this test will be true when end < 0.
     * The range is empty when start > end or start >= length. */
    if (start > end || start >= llen) {
        addReply(c,shared.emptyarray);
        return;
    }
    if (end >= llen) end = llen-1;
    rangelen = (end-start)+1;

    /* Return the result in form of a multi-bulk reply */
    addReplyArrayLen(c,rangelen);

    int from = reverse ? end : start;
    
    if (o->encoding == OBJ_ENCODING_QUICKLIST) {
        /* WASM-safe quicklist iteration */
        int direction = reverse ? AL_START_TAIL : AL_START_HEAD;
        quicklistIter *iter = quicklistGetIteratorAtIdx(o->ptr, direction, from);
        if (!iter) {
            printf("WASM_SAFE: Failed to create quicklist iterator\n");
            /* Fill with null replies for the expected range */
            for (int i = 0; i < rangelen; i++) {
                addReplyBulkCBuffer(c, "", 0);
            }
            return;
        }
        
        while(rangelen--) {
            quicklistEntry qe;
            if (!quicklistNext(iter, &qe)) {
                printf("WASM_SAFE: quicklistNext failed\n");
                addReplyBulkCBuffer(c, "", 0);
                continue;
            }
            
            if (qe.value) {
                addReplyBulkCBuffer(c, qe.value, qe.sz);
            } else {
                addReplyBulkLongLong(c, qe.longval);
            }
        }
        quicklistReleaseIterator(iter);
    } else if (o->encoding == OBJ_ENCODING_LISTPACK) {
        /* WASM-safe listpack iteration */
        unsigned char *lp = o->ptr;
        if (!lp) {
            printf("WASM_SAFE: Null listpack pointer\n");
            for (int i = 0; i < rangelen; i++) {
                addReplyBulkCBuffer(c, "", 0);
            }
            return;
        }
        
        unsigned char *p = lpSeek(lp, from);
        const size_t lpbytes = lpBytes(lp);
        int64_t vlen;

        while(rangelen--) {
            if (!p) {
                printf("WASM_SAFE: Null listpack position\n");
                addReplyBulkCBuffer(c, "", 0);
                continue;
            }
            
            unsigned char buf[LP_INTBUF_SIZE];
            unsigned char *vstr = lpGet(p, &vlen, buf);
            if (vstr) {
                addReplyBulkCBuffer(c, vstr, vlen);
            } else {
                printf("WASM_SAFE: Failed to get listpack value\n");
                addReplyBulkCBuffer(c, "", 0);
            }
            p = reverse ? lpPrev(lp, p) : lpNextWithBytes(lp, p, lpbytes);
        }
    } else {
        printf("WASM_SAFE: Unknown list encoding %d\n", o->encoding);
        for (int i = 0; i < rangelen; i++) {
            addReplyBulkCBuffer(c, "", 0);
        }
    }
}

/* WASM-safe list command implementations */
void wasm_safe_rpush_command(client *c) {
    kvobj *o;
    int pushed = 0;
    unsigned long llen;
    
    /* Basic validation - RPUSH requires at least 3 args: RPUSH key value */
    if (!c || c->argc < 3 || !c->argv) {
        printf("WASM_SAFE: Invalid RPUSH arguments (argc=%d)\n", c ? c->argc : -1);
        if (c) addReplyError(c, "ERR invalid arguments");
        return;
    }

    o = lookupKeyWrite(c->db,c->argv[1]);
    if (checkType(c,o,OBJ_LIST)) return;
    
    if (!o) {
        o = createQuicklistObject(-2, -1);
        dbAdd(c->db,c->argv[1],&o);
    }
    
    llen = listTypeLength(o);
    for (int j = 2; j < c->argc; j++) {
        listTypePush(o,c->argv[j],LIST_TAIL);
        pushed++;
    }
    
    addReplyLongLong(c, llen + pushed);
    signalModifiedKey(c,c->db,c->argv[1]);
    notifyKeyspaceEvent(NOTIFY_LIST,"rpush",c->argv[1],c->db->id);
}

void wasm_safe_lpop_command(client *c) {
    if (!c || c->argc < 2 || !c->argv) {
        printf("WASM_SAFE: Invalid LPOP arguments (argc=%d)\n", c ? c->argc : -1);
        if (c) addReplyError(c, "ERR invalid arguments");
        return;
    }
    
    kvobj *o = lookupKeyWriteOrReply(c,c->argv[1],shared.null[c->resp]);
    if (o == NULL || checkType(c,o,OBJ_LIST)) return;
    
    robj *value = listTypePop(o,LIST_HEAD);
    if (value == NULL) {
        addReplyNull(c);
    } else {
        addReplyBulk(c,value);
        decrRefCount(value);
        if (listTypeLength(o) == 0) {
            dbDelete(c->db,c->argv[1]);
            notifyKeyspaceEvent(NOTIFY_GENERIC,"del",c->argv[1],c->db->id);
        }
        signalModifiedKey(c,c->db,c->argv[1]);
        notifyKeyspaceEvent(NOTIFY_LIST,"lpop",c->argv[1],c->db->id);
    }
}

void wasm_safe_rpop_command(client *c) {
    if (!c || c->argc < 2 || !c->argv) {
        printf("WASM_SAFE: Invalid RPOP arguments (argc=%d)\n", c ? c->argc : -1);
        if (c) addReplyError(c, "ERR invalid arguments");
        return;
    }
    
    kvobj *o = lookupKeyWriteOrReply(c,c->argv[1],shared.null[c->resp]);
    if (o == NULL || checkType(c,o,OBJ_LIST)) return;
    
    robj *value = listTypePop(o,LIST_TAIL);
    if (value == NULL) {
        addReplyNull(c);
    } else {
        addReplyBulk(c,value);
        decrRefCount(value);
        if (listTypeLength(o) == 0) {
            dbDelete(c->db,c->argv[1]);
            notifyKeyspaceEvent(NOTIFY_GENERIC,"del",c->argv[1],c->db->id);
        }
        signalModifiedKey(c,c->db,c->argv[1]);
        notifyKeyspaceEvent(NOTIFY_LIST,"rpop",c->argv[1],c->db->id);
    }
}

void wasm_safe_llen_command(client *c) {
    if (!c || c->argc < 2 || !c->argv) {
        printf("WASM_SAFE: Invalid LLEN arguments (argc=%d)\n", c ? c->argc : -1);
        if (c) addReplyError(c, "ERR invalid arguments");
        return;
    }
    
    kvobj *o = lookupKeyReadOrReply(c,c->argv[1],shared.czero);
    if (o == NULL || checkType(c,o,OBJ_LIST)) return;
    addReplyLongLong(c,listTypeLength(o));
}

void wasm_safe_lindex_command(client *c) {
    if (!c || !c->argv || c->argc < 3) {
        printf("WASM_SAFE: Invalid LINDEX arguments\n");
        addReplyError(c, "ERR invalid arguments");
        return;
    }
    
    kvobj *o = lookupKeyReadOrReply(c,c->argv[1],shared.null[c->resp]);
    if (o == NULL || checkType(c,o,OBJ_LIST)) return;
    long index;

    if ((getLongFromObjectOrReply(c, c->argv[2], &index, NULL) != C_OK))
        return;

    listTypeIterator *iter = listTypeInitIterator(o, index, LIST_TAIL);
    if (!iter) {
        printf("WASM_SAFE: Failed to create list iterator\n");
        addReplyNull(c);
        return;
    }
    
    listTypeEntry entry;
    unsigned char *vstr;
    size_t vlen;
    long long lval;

    if (listTypeNext(iter, &entry)) {
        vstr = listTypeGetValue(&entry, &vlen, &lval);
        if (vstr) {
            addReplyBulkCBuffer(c, vstr, vlen);
        } else {
            addReplyBulkLongLong(c, lval);
        }
    } else {
        addReplyNull(c);
    }

    listTypeReleaseIterator(iter);
}

void wasm_safe_lrange_command(client *c) {
    if (!c || !c->argv || c->argc < 4) {
        printf("WASM_SAFE: Invalid LRANGE arguments\n");
        addReplyError(c, "ERR invalid arguments");
        return;
    }
    
    kvobj *o;
    long start, end;

    if ((getLongFromObjectOrReply(c, c->argv[2], &start, NULL) != C_OK) ||
        (getLongFromObjectOrReply(c, c->argv[3], &end, NULL) != C_OK)) return;

    if ((o = lookupKeyReadOrReply(c,c->argv[1],shared.emptyarray)) == NULL
         || checkType(c,o,OBJ_LIST)) return;

    wasm_safe_add_list_range_reply(c,o,start,end,0);
}

void wasm_safe_lset_command(client *c) {
    if (!c || !c->argv || c->argc < 4) {
        printf("WASM_SAFE: Invalid LSET arguments\n");
        addReplyError(c, "ERR invalid arguments");
        return;
    }
    
    kvobj *o = lookupKeyWriteOrReply(c, c->argv[1], shared.nokeyerr);
    if (o == NULL || checkType(c,o,OBJ_LIST)) return;
    long index;
    robj *value = c->argv[3];

    if ((getLongFromObjectOrReply(c, c->argv[2], &index, NULL) != C_OK))
        return;

    listTypeTryConversionAppend(o,c->argv,3,3,NULL,NULL);
    if (listTypeReplaceAtIndex(o,index,value)) {
        /* We might replace a big item with a small one or vice versa, but we've
         * already handled the growing case in listTypeTryConversionAppend()
         * above, so here we just need to try the conversion for shrinking. */
        listTypeTryConversion(o,LIST_CONV_SHRINKING,NULL,NULL);
        addReply(c,shared.ok);
        signalModifiedKey(c,c->db,c->argv[1]);
        notifyKeyspaceEvent(NOTIFY_LIST,"lset",c->argv[1],c->db->id);
        server.dirty++;
    } else {
        addReplyErrorObject(c,shared.outofrangeerr);
    }
}
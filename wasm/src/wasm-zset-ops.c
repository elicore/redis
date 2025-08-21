#include "wasm-zset-ops.h"
#include <math.h>
#include <stdio.h>
#include <string.h>

/* WASM-specific result handler functions */
static void wasm_zrangeResultBeginClient(zrange_result_handler *handler, long length) {
    if (handler->withscores) {
        addReplyArrayLen(handler->client, length * 2);
    } else {
        addReplyArrayLen(handler->client, length);
    }
}

static void wasm_zrangeResultFinalizeClient(zrange_result_handler *handler, size_t result_count) {
    /* Nothing to do for client results */
    UNUSED(handler);
    UNUSED(result_count);
}

static void wasm_zrangeResultEmitCBufferToClient(zrange_result_handler *handler, const void *p, size_t len, double score) {
    addReplyBulkCBuffer(handler->client, p, len);
    if (handler->withscores) {
        addReplyDouble(handler->client, score);
    }
}

static void wasm_zrangeResultEmitLongLongToClient(zrange_result_handler *handler, long long ll, double score) {
    addReplyBulkLongLong(handler->client, ll);
    if (handler->withscores) {
        addReplyDouble(handler->client, score);
    }
}

void wasm_zrangeResultHandlerInit(zrange_result_handler *handler, client *client, zrange_consumer_type type) {
    memset(handler, 0, sizeof(*handler));
    handler->client = client;
    handler->type = type;
    
    switch (type) {
    case ZRANGE_CONSUMER_TYPE_CLIENT:
        handler->beginResultEmission = wasm_zrangeResultBeginClient;
        handler->finalizeResultEmission = wasm_zrangeResultFinalizeClient;
        handler->emitResultFromCBuffer = wasm_zrangeResultEmitCBufferToClient;
        handler->emitResultFromLongLong = wasm_zrangeResultEmitLongLongToClient;
        break;
    default:
        break;
    }
}

void wasm_zrangeResultHandlerScoreEmissionEnable(zrange_result_handler *handler) {
    handler->withscores = 1;
}

/* WASM-safe skiplist operations for sorted sets */
zskiplistNode* wasm_safe_skiplist_node_access(zskiplistNode *node, const char *operation) {
    if (!WASM_IS_VALID_PTR(node)) {
        return NULL;
    }
    return node;
}

zskiplistNode* wasm_safe_get_element_by_rank(zskiplist *zsl, unsigned long rank) {
    if (!WASM_IS_VALID_PTR(zsl)) {
        return NULL;
    }
    
    if (!WASM_IS_VALID_PTR(zsl->header)) {
        return NULL;
    }
    
    if (rank == 0 || rank > zsl->length) {
        return NULL;
    }
    
    zskiplistNode *x = zsl->header;
    unsigned long traversed = 0;
    
    /* Traverse from highest level to lowest with safety checks */
    for (int i = zsl->level - 1; i >= 0; i--) {
        /* Safety check before accessing level array */
        if (!WASM_IS_VALID_PTR(x)) {
            return NULL;
        }
        
        /* Check bounds of level array access */
        if (i >= ZSKIPLIST_MAXLEVEL) {
            return NULL;
        }
        
        while (x->level[i].forward && (traversed + x->level[i].span) <= rank) {
            /* Safety check before following forward pointer */
            if (!WASM_IS_VALID_PTR(x->level[i].forward)) {
                return NULL;
            }
            
            traversed += x->level[i].span;
            x = x->level[i].forward;
            
            /* Additional safety check after following pointer */
            if (!WASM_IS_VALID_PTR(x)) {
                return NULL;
            }
        }
        
        if (traversed == rank) {
            return x;
        }
    }
    
    return NULL;
}

zskiplistNode* wasm_safe_skiplist_forward(zskiplistNode *node) {
    if (!WASM_IS_VALID_PTR(node)) {
        return NULL;
    }
    
    zskiplistNode *next = node->level[0].forward;
    if (!WASM_IS_VALID_PTR(next)) {
        /* End of list is expected, don't log error for NULL */
        return NULL;
    }
    
    return next;
}

zskiplistNode* wasm_safe_skiplist_backward(zskiplistNode *node) {
    if (!WASM_IS_VALID_PTR(node)) {
        return NULL;
    }
    
    zskiplistNode *prev = node->backward;
    if (!WASM_IS_VALID_PTR(prev)) {
        /* End of list is expected, don't log error for NULL */
        return NULL;
    }
    
    return prev;
}

sds wasm_safe_get_skiplist_element(zskiplistNode *node) {
    if (!WASM_IS_VALID_PTR(node)) {
        return NULL;
    }
    
    sds ele = node->ele;
    if (!WASM_IS_VALID_PTR(ele)) {
        return NULL;
    }
    
    return ele;
}

double wasm_safe_get_skiplist_score(zskiplistNode *node) {
    if (!WASM_IS_VALID_PTR(node)) {
        return 0.0;
    }
    
    return node->score;
}

/* WASM-safe random level generation */
int wasm_safe_zslRandomLevel(void) {
    int level = 1;
    /* Use a simple random level generation that's safe for WASM */
    while ((random() & 0xFFFF) < (ZSKIPLIST_P * 0xFFFF)) {
        level += 1;
        if (level >= ZSKIPLIST_MAXLEVEL) break;
    }
    return (level < ZSKIPLIST_MAXLEVEL) ? level : ZSKIPLIST_MAXLEVEL;
}

/* WASM-safe node creation with memory validation */
zskiplistNode* wasm_safe_zslCreateNode(int level, double score, sds ele) {
    if (level < 1 || level > ZSKIPLIST_MAXLEVEL) {
        return NULL;
    }
    
    if (!WASM_IS_VALID_PTR(ele)) {
        return NULL;
    }
    
    /* Calculate size with overflow protection */
    size_t level_size = level * sizeof(struct zskiplistLevel);
    size_t total_size = sizeof(zskiplistNode) + level_size;
    
    /* Check for overflow */
    if (total_size < sizeof(zskiplistNode) || level_size / sizeof(struct zskiplistLevel) != level) {
        return NULL;
    }
    
    zskiplistNode *zn = zmalloc(total_size);
    if (!WASM_IS_VALID_PTR(zn)) {
        return NULL;
    }
    
    zn->score = score;
    zn->ele = ele;
    
    /* Initialize level array */
    for (int i = 0; i < level; i++) {
        zn->level[i].forward = NULL;
        zn->level[i].span = 0;
    }
    
    zn->backward = NULL;
    
    return zn;
}

/* WASM-safe skiplist insertion - complete reimplementation for WASM safety */
zskiplistNode* wasm_safe_zslInsert(zskiplist *zsl, double score, sds ele) {
    if (!WASM_IS_VALID_PTR(zsl)) {
        return NULL;
    }
    
    if (!WASM_IS_VALID_PTR(ele)) {
        return NULL;
    }
    
    if (isnan(score)) {
        return NULL;
    }
    
    if (!WASM_IS_VALID_PTR(zsl->header)) {
        return NULL;
    }
    
    /* Validate skiplist level bounds */
    if (zsl->level < 1 || zsl->level > ZSKIPLIST_MAXLEVEL) {
        return NULL;
    }
    
    zskiplistNode *update[ZSKIPLIST_MAXLEVEL];
    unsigned long rank[ZSKIPLIST_MAXLEVEL];
    zskiplistNode *x = zsl->header;
    int i, level;
    
    /* WASM-safe traversal to find insertion point */
    for (i = zsl->level - 1; i >= 0; i--) {
        if (i < 0 || i >= ZSKIPLIST_MAXLEVEL) {
            return NULL;
        }
        
        /* Store rank that is crossed to reach the insert position */
        rank[i] = (i == (zsl->level - 1)) ? 0 : rank[i + 1];
        
        /* WASM-safe forward traversal */
        while (true) {
            if (!WASM_IS_VALID_PTR(x)) {
                return NULL;
            }
            
            /* Check bounds before accessing level array */
            if (i >= ZSKIPLIST_MAXLEVEL) {
                return NULL;
            }
            
            zskiplistNode *forward = x->level[i].forward;
            
            /* If no forward node, we've reached the end of this level */
            if (!forward) {
                break;
            }
            
            if (!WASM_IS_VALID_PTR(forward)) {
                return NULL;
            }
            
            if (!WASM_IS_VALID_PTR(forward->ele)) {
                return NULL;
            }
            
            /* Compare scores and elements safely */
            if (forward->score < score || 
                (forward->score == score && sdscmp(forward->ele, ele) < 0)) {
                
                rank[i] += x->level[i].span;
                x = forward;
            } else {
                break;
            }
        }
        
        update[i] = x;
    }
    
    /* Generate random level for new node */
    level = wasm_safe_zslRandomLevel();
    if (level < 1 || level > ZSKIPLIST_MAXLEVEL) {
        return NULL;
    }
    
    /* Adjust skiplist level if needed */
    if (level > zsl->level) {
        for (i = zsl->level; i < level; i++) {
            if (i < 0 || i >= ZSKIPLIST_MAXLEVEL) {
                return NULL;
            }
            
            rank[i] = 0;
            update[i] = zsl->header;
            
            if (!WASM_IS_VALID_PTR(zsl->header)) {
                return NULL;
            }
            
            update[i]->level[i].span = zsl->length;
        }
        zsl->level = level;
    }
    
    /* Create new node with WASM-safe allocation */
    x = wasm_safe_zslCreateNode(level, score, ele);
    if (!WASM_IS_VALID_PTR(x)) {
        return NULL;
    }
    
    /* WASM-safe node insertion */
    for (i = 0; i < level; i++) {
        if (i < 0 || i >= ZSKIPLIST_MAXLEVEL) {
            zfree(x); /* Use zfree instead of zslFreeNode to avoid recursion */
            return NULL;
        }
        
        if (!WASM_IS_VALID_PTR(update[i])) {
            zfree(x);
            return NULL;
        }
        
        x->level[i].forward = update[i]->level[i].forward;
        update[i]->level[i].forward = x;
        
        /* Update span covered by update[i] as x is inserted here */
        x->level[i].span = update[i]->level[i].span - (rank[0] - rank[i]);
        update[i]->level[i].span = (rank[0] - rank[i]) + 1;
    }
    
    /* Increment span for untouched levels */
    for (i = level; i < zsl->level; i++) {
        if (i < 0 || i >= ZSKIPLIST_MAXLEVEL) {
            continue; /* Skip invalid levels silently */
        }
        
        if (!WASM_IS_VALID_PTR(update[i])) {
            continue; /* Skip invalid update nodes silently */
        }
        
        update[i]->level[i].span++;
    }
    
    /* Set backward pointer safely */
    x->backward = (update[0] == zsl->header) ? NULL : update[0];
    
    /* Update forward node's backward pointer if needed */
    if (WASM_IS_VALID_PTR(x->level[0].forward)) {
        x->level[0].forward->backward = x;
    } else {
        zsl->tail = x;
    }
    
    zsl->length++;
    
    return x;
}

/* WASM-safe sorted set object creation */
robj* wasm_safe_zset_type_create(size_t size_hint, size_t val_len_hint) {
    /* Always prefer listpack for small sets in WASM to avoid skiplist complexity */
    if (size_hint <= server.zset_max_listpack_entries &&
        val_len_hint <= server.zset_max_listpack_value) {
        return createZsetListpackObject();
    }
    
    robj *zobj = createZsetObject();
    if (!WASM_IS_VALID_PTR(zobj)) {
        return NULL;
    }
    
    zset *zs = zobj->ptr;
    if (!WASM_IS_VALID_PTR(zs)) {
        decrRefCount(zobj);
        return NULL;
    }
    
    /* Expand dictionary with safety checks */
    if (WASM_IS_VALID_PTR(zs->dict) && size_hint > 0) {
        dictExpand(zs->dict, size_hint);
    }
    
    return zobj;
}

/* WASM-safe sorted set add with comprehensive memory safety */
int wasm_safe_zset_add(robj *zobj, double score, sds ele, int in_flags, int *out_flags, double *newscore) {
    if (!WASM_IS_VALID_PTR(zobj) || !WASM_IS_VALID_PTR(ele) || !out_flags) {
        if (out_flags) *out_flags = ZADD_OUT_NAN;
        return 0;
    }
    
    /* Initialize output flags */
    *out_flags = 0;
    
    /* Validate score */
    if (isnan(score)) {
        *out_flags = ZADD_OUT_NAN;
        return 0;
    }
    
    /* Parse flags */
    int incr = (in_flags & ZADD_IN_INCR) != 0;
    int nx = (in_flags & ZADD_IN_NX) != 0;
    int xx = (in_flags & ZADD_IN_XX) != 0;
    int gt = (in_flags & ZADD_IN_GT) != 0;
    int lt = (in_flags & ZADD_IN_LT) != 0;
    
    /* Handle listpack encoding with WASM safety */
    if (zobj->encoding == OBJ_ENCODING_LISTPACK) {
        unsigned char *zl = zobj->ptr;
        if (!WASM_IS_VALID_PTR(zl)) {
            *out_flags = ZADD_OUT_NAN;
            return 0;
        }
        
        unsigned char *eptr;
        double curscore;
        
        /* Safe search for existing element */
        eptr = zzlFind(zl, ele, &curscore);
        
        if (eptr != NULL) {
            /* Element exists */
            
            if (nx) {
                *out_flags |= ZADD_OUT_NOP;
                return 1;
            }
            
            if (incr) {
                score += curscore;
                if (isnan(score)) {
                    *out_flags |= ZADD_OUT_NAN;
                    return 0;
                }
            }
            
            /* GT/LT checks */
            if ((lt && score >= curscore) || (gt && score <= curscore)) {
                *out_flags |= ZADD_OUT_NOP;
                return 1;
            }
            
            if (newscore) *newscore = score;
            
            /* Update score if changed */
            if (score != curscore) {
                zobj->ptr = zzlDelete(zobj->ptr, eptr);
                zobj->ptr = zzlInsert(zobj->ptr, ele, score);
                *out_flags |= ZADD_OUT_UPDATED;
            }
            return 1;
            
        } else if (!xx) {
            /* Element doesn't exist and xx flag not set */
            
            /* Check if we need to convert to skiplist */
            if (zzlLength(zobj->ptr) + 1 > server.zset_max_listpack_entries ||
                sdslen(ele) > server.zset_max_listpack_value ||
                !lpSafeToAdd(zobj->ptr, sdslen(ele))) {
                
                zsetConvertAndExpand(zobj, OBJ_ENCODING_SKIPLIST, zsetLength(zobj) + 1);
                /* Fall through to skiplist handling */
            } else {
                zobj->ptr = zzlInsert(zobj->ptr, ele, score);
                if (newscore) *newscore = score;
                *out_flags |= ZADD_OUT_ADDED;
                return 1;
            }
        } else {
            *out_flags |= ZADD_OUT_NOP;
            return 1;
        }
    }
    
    /* Handle skiplist encoding with WASM safety */
    if (zobj->encoding == OBJ_ENCODING_SKIPLIST) {
        zset *zs = zobj->ptr;
        if (!WASM_IS_VALID_PTR(zs)) {
            *out_flags = ZADD_OUT_NAN;
            return 0;
        }
        
        if (!WASM_IS_VALID_PTR(zs->dict) || !WASM_IS_VALID_PTR(zs->zsl)) {
            *out_flags = ZADD_OUT_NAN;
            return 0;
        }
        
        dictEntry *de = dictFind(zs->dict, ele);
        
        if (de != NULL) {
            /* Element exists */
            if (nx) {
                *out_flags |= ZADD_OUT_NOP;
                return 1;
            }
            
            /* Get current score with safety check */
            double *score_ptr = dictGetVal(de);
            if (!WASM_IS_VALID_PTR(score_ptr)) {
                *out_flags = ZADD_OUT_NAN;
                return 0;
            }
            
            double curscore = *score_ptr;
            
            if (incr) {
                score += curscore;
                if (isnan(score)) {
                    *out_flags |= ZADD_OUT_NAN;
                    return 0;
                }
            }
            
            /* GT/LT checks */
            if ((lt && score >= curscore) || (gt && score <= curscore)) {
                *out_flags |= ZADD_OUT_NOP;
                return 1;
            }
            
            if (newscore) *newscore = score;
            
            /* Update score if changed */
            if (score != curscore) {
                zskiplistNode *znode = zslUpdateScore(zs->zsl, curscore, ele, score);
                if (!WASM_IS_VALID_PTR(znode)) {
                    *out_flags = ZADD_OUT_NAN;
                    return 0;
                }
                
                /* Update dictionary entry */
                dictSetVal(zs->dict, de, &znode->score);
                *out_flags |= ZADD_OUT_UPDATED;
            }
            return 1;
            
        } else if (!xx) {
            /* Element doesn't exist and xx flag not set */
            
            sds ele_copy = sdsdup(ele);
            if (!WASM_IS_VALID_PTR(ele_copy)) {
                *out_flags = ZADD_OUT_NAN;
                return 0;
            }
            
            zskiplistNode *znode = wasm_safe_zslInsert(zs->zsl, score, ele_copy);
            if (!WASM_IS_VALID_PTR(znode)) {
                sdsfree(ele_copy);
                *out_flags = ZADD_OUT_NAN;
                return 0;
            }
            
            /* Add to dictionary */
            int dict_result = dictAdd(zs->dict, ele_copy, &znode->score);
            if (dict_result != DICT_OK) {
                /* Remove from skiplist since dict failed */
                zslDelete(zs->zsl, score, ele_copy, NULL);
                sdsfree(ele_copy);
                *out_flags = ZADD_OUT_NAN;
                return 0;
            }
            
            *out_flags |= ZADD_OUT_ADDED;
            if (newscore) *newscore = score;
            return 1;
            
        } else {
            *out_flags |= ZADD_OUT_NOP;
            return 1;
        }
    }
    
    *out_flags = ZADD_OUT_NAN;
    return 0;
}

/* WASM-safe sorted set range by rank implementation */
void wasm_safe_generic_zrange_by_rank_command(zrange_result_handler *handler,
    robj *zobj, long start, long end, int withscores, int reverse) {
    
    if (!handler || !zobj) {
        if (handler) {
            handler->beginResultEmission(handler, 0);
            handler->finalizeResultEmission(handler, 0);
        }
        return;
    }
    
    client *c = handler->client;
    long llen = zsetLength(zobj);
    
    /* Sanitize indexes */
    if (start < 0) start = llen + start;
    if (end < 0) end = llen + end;
    if (start < 0) start = 0;
    
    /* Check for empty range */
    if (start > end || start >= llen) {
        handler->beginResultEmission(handler, 0);
        handler->finalizeResultEmission(handler, 0);
        return;
    }
    
    if (end >= llen) end = llen - 1;
    long rangelen = (end - start) + 1;
    
    handler->beginResultEmission(handler, rangelen);
    
    long processed = 0; /* Track actual number of elements processed */
    
    if (zobj->encoding == OBJ_ENCODING_LISTPACK) {
        /* Use standard listpack traversal - should be safe */
        unsigned char *zl = zobj->ptr;
        if (!zl) {
            handler->finalizeResultEmission(handler, 0);
            return;
        }
        
        unsigned char *eptr, *sptr;
        unsigned char *vstr;
        unsigned int vlen;
        long long vlong;
        double score = 0.0;

        if (reverse)
            eptr = lpSeek(zl, -2 - (2 * start));
        else
            eptr = lpSeek(zl, 2 * start);

        if (!eptr) {
            handler->finalizeResultEmission(handler, 0);
            return;
        }
        
        sptr = lpNext(zl, eptr);
        if (!sptr) {
            handler->finalizeResultEmission(handler, 0);
            return;
        }

        while (rangelen-- > 0 && eptr && sptr) {
            vstr = lpGetValue(eptr, &vlen, &vlong);
            if (!vstr && vlen != 0) {
                break;
            }

            if (withscores) {
                score = zzlGetScore(sptr);
            }

            if (vstr == NULL) {
                handler->emitResultFromLongLong(handler, vlong, score);
            } else {
                handler->emitResultFromCBuffer(handler, vstr, vlen, score);
            }
            
            processed++;

            if (reverse) {
                zzlPrev(zl, &eptr, &sptr);
            } else {
                zzlNext(zl, &eptr, &sptr);
            }
        }
        
    } else if (zobj->encoding == OBJ_ENCODING_SKIPLIST) {
        /* WASM-safe skiplist traversal */
        zset *zs = zobj->ptr;
        if (!WASM_IS_VALID_PTR(zs)) {
            handler->finalizeResultEmission(handler, 0);
            return;
        }
        
        zskiplist *zsl = zs->zsl;
        if (!WASM_IS_VALID_PTR(zsl)) {
            handler->finalizeResultEmission(handler, 0);
            return;
        }
        
        zskiplistNode *ln = NULL;
        
        /* Find starting position with safety checks */
        if (reverse) {
            ln = wasm_safe_skiplist_node_access(zsl->tail, "tail access");
            if (start > 0 && ln) {
                /* For reverse, we want element at position (llen - start) */
                unsigned long target_rank = llen - start;
                ln = wasm_safe_get_element_by_rank(zsl, target_rank);
            }
        } else {
            /* For forward, start from first element if start == 0 */
            if (start == 0) {
                if (WASM_IS_VALID_PTR(zsl->header)) {
                    ln = wasm_safe_skiplist_forward(zsl->header);
                }
            } else {
                /* Get element at rank start+1 (1-based ranking) */
                ln = wasm_safe_get_element_by_rank(zsl, start + 1);
            }
        }
        
        if (!ln) {
            handler->finalizeResultEmission(handler, 0);
            return;
        }
        
        /* Traverse with bounds checking */
        long max_iterations = rangelen + 10; /* Safety limit */
        long iterations = 0;
        
        while (rangelen-- > 0 && ln && iterations < max_iterations) {
            iterations++;
            
            sds ele = wasm_safe_get_skiplist_element(ln);
            if (!ele) {
                break;
            }
            
            double score = wasm_safe_get_skiplist_score(ln);
            
            handler->emitResultFromCBuffer(handler, ele, sdslen(ele), score);
            processed++;
            
            /* Move to next element with safety checks */
            if (reverse) {
                ln = wasm_safe_skiplist_backward(ln);
            } else {
                ln = wasm_safe_skiplist_forward(ln);
            }
        }
        
    } else {
        handler->finalizeResultEmission(handler, 0);
        return;
    }
    
    handler->finalizeResultEmission(handler, processed);
}

/* Custom command implementations removed - using original Redis commands instead */

/* All custom command implementations removed - using original Redis commands instead */
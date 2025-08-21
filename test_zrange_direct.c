#include "server.h"
#include <stdio.h>
#include <assert.h>

// Forward declarations for internal functions we want to test
void createSharedObjects(void);
zskiplistNode *zslNthInLexRange(zskiplist *zsl, zlexrangespec *range, long n);

// Helper to create a skiplist-encoded zset for testing
robj *create_test_zset(void) {
    robj *zobj = createZsetObject();
    server.zset_max_listpack_entries = 0; // Force skiplist encoding

    zsetAdd(zobj, 0, sdsnew("alpha"), ZADD_IN_NONE, NULL, NULL);
    zsetAdd(zobj, 0, sdsnew("bar"), ZADD_IN_NONE, NULL, NULL);
    zsetAdd(zobj, 0, sdsnew("cool"), ZADD_IN_NONE, NULL, NULL);
    zsetAdd(zobj, 0, sdsnew("down"), ZADD_IN_NONE, NULL, NULL);
    zsetAdd(zobj, 0, sdsnew("elephant"), ZADD_IN_NONE, NULL, NULL);
    zsetAdd(zobj, 0, sdsnew("foo"), ZADD_IN_NONE, NULL, NULL);
    zsetAdd(zobj, 0, sdsnew("great"), ZADD_IN_NONE, NULL, NULL);
    zsetAdd(zobj, 0, sdsnew("hill"), ZADD_IN_NONE, NULL, NULL);
    zsetAdd(zobj, 0, sdsnew("omega"), ZADD_IN_NONE, NULL, NULL);
    
    serverAssert(zobj->encoding == OBJ_ENCODING_SKIPLIST);
    return zobj;
}

int main(int argc, char **argv) {
    // Basic server initialization
    server.hz = 10;
    createSharedObjects();

    printf("--- Starting zslNthInLexRange bug reproduction ---\n");

    robj *zobj = create_test_zset();
    zset *zs = zobj->ptr;
    zskiplist *zsl = zs->zsl;

    zlexrangespec range;
    robj *max_obj = createStringObject("[cool", 5);
    robj *min_robj = createStringObject("-", 1);

    // This simulates the range for: ZRANGEBYLEX zset - [cool
    assert(zslParseLexRange(min_robj, max_obj, &range) == C_OK);

    // The failing TCL test was: zrangebylex zset - [cool LIMIT -1 2]
    // This is ambiguous. Let's test getting the last element in the range (n=-1).
    printf("\nTesting zslNthInLexRange with n = -1 (last element):\n");
    zskiplistNode *ln = zslNthInLexRange(zsl, &range, -1);

    if (ln) {
        printf("  - Found element: %s\n", (char*)ln->ele);
    } else {
        printf("  - Found element: NULL (This is the bug!)\n");
    }

    // The expected result from the TCL test for 'cool' suggests it should find something.
    // A NULL result here confirms the bug is in zslNthInLexRange.
    assert(ln != NULL);
    assert(strcmp(ln->ele, "cool") == 0);
    
    printf("\n--- Test complete ---\n");

    // Cleanup
    decrRefCount(zobj);
    decrRefCount(max_obj);
    decrRefCount(min_robj);
    zslFreeLexRange(&range);

    return 0;
}
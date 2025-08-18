#ifndef LUA_H_WASM_STUB
#define LUA_H_WASM_STUB

/* WASM stub for lua.h - Redis is compiled without Lua support */

#ifdef NO_LUA

/* Lua state type stub */
typedef struct lua_State lua_State;

/* Lua debug type stub */
typedef struct lua_Debug {
    int event;
    const char *name;
    const char *namewhat;
    const char *what;
    const char *source;
    int currentline;
    int nups;
    int linedefined;
    int lastlinedefined;
    char short_src[60];
} lua_Debug;

/* Lua number and integer types */
typedef double lua_Number;
typedef long long lua_Integer;

/* Lua constants */
#define LUA_OK 0
#define LUA_REGISTRYINDEX (-1001000)
#define LUA_MULTRET (-1)

/* Lua stack manipulation stubs */
#define lua_gettop(L) 0
#define lua_settop(L, idx) ((void)0)
#define lua_pushvalue(L, idx) ((void)0)
#define lua_remove(L, idx) ((void)0)
#define lua_insert(L, idx) ((void)0)
#define lua_replace(L, idx) ((void)0)
#define lua_checkstack(L, sz) 1
#define lua_xmove(from, to, n) ((void)0)

/* Lua type testing stubs */
#define lua_isnumber(L, idx) 0
#define lua_isstring(L, idx) 0
#define lua_iscfunction(L, idx) 0
#define lua_isuserdata(L, idx) 0
#define lua_type(L, idx) 0
#define lua_typename(L, tp) "none"

/* Lua value access stubs */
#define lua_tonumber(L, idx) 0.0
#define lua_tointeger(L, idx) 0
#define lua_toboolean(L, idx) 0
#define lua_tolstring(L, idx, len) NULL
#define lua_tostring(L, idx) NULL
#define lua_objlen(L, idx) 0
#define lua_tocfunction(L, idx) NULL
#define lua_touserdata(L, idx) NULL
#define lua_tothread(L, idx) NULL
#define lua_topointer(L, idx) NULL

/* Lua stack push stubs */
#define lua_pushnil(L) ((void)0)
#define lua_pushnumber(L, n) ((void)0)
#define lua_pushinteger(L, n) ((void)0)
#define lua_pushlstring(L, s, l) ((void)0)
#define lua_pushstring(L, s) ((void)0)
#define lua_pushcclosure(L, fn, n) ((void)0)
#define lua_pushboolean(L, b) ((void)0)
#define lua_pushlightuserdata(L, p) ((void)0)
#define lua_pushthread(L) 0

/* Lua function call stubs */
#define lua_call(L, nargs, nresults) ((void)0)
#define lua_pcall(L, nargs, nresults, errfunc) 0
#define lua_cpcall(L, func, ud) 0

/* Lua table access stubs */
#define lua_gettable(L, idx) ((void)0)
#define lua_getfield(L, idx, k) ((void)0)
#define lua_rawget(L, idx) ((void)0)
#define lua_rawgeti(L, idx, n) ((void)0)
#define lua_createtable(L, narr, nrec) ((void)0)
#define lua_newtable(L) ((void)0)
#define lua_settable(L, idx) ((void)0)
#define lua_setfield(L, idx, k) ((void)0)
#define lua_rawset(L, idx) ((void)0)
#define lua_rawseti(L, idx, n) ((void)0)

/* Lua state management stubs */
static inline lua_State *luaL_newstate(void) { return NULL; }
static inline void lua_close(lua_State *L) { (void)L; }

#else
/* If NO_LUA is not defined, include the real lua.h */
#error "Real lua.h should be included when NO_LUA is not defined"
#endif /* NO_LUA */

#endif /* LUA_H_WASM_STUB */
# Gemini Agent Instructions for Redis WASM Project

This document provides the necessary context and instructions for an AI agent to effectively contribute to the Redis WASM project. Your primary goal is to assist in developing, testing, and packaging Redis for WebAssembly environments, adhering to the project plan and architecture.

## Guiding Principles

1. **Verify, Don't Just Trust**: Always begin by building and testing the current state of the codebase. The code is the single source of truth. Do not rely solely on documentation (`.md` files) for project status.
2. **Reuse, Don't Rewrite**: When implementing features or fixing bugs, prioritize reusing the original Redis C code. Your goal is to *adapt* for the WASM environment, not rewrite. Create minimal shims or wrappers only where absolutely necessary.
3. **Ensure Functional Tests**: Tests must be meaningful. They must validate not only that the code runs without error but also that it produces the correct output and has the expected side effects. Assertions must be specific and thorough.

## 1. Project Overview

The objective is to compile the Redis server to WebAssembly (WASM) for use in browser environments. This creates a high-performance, in-memory database that runs entirely client-side, accessible via the standard Redis protocol (RESP) through a WebSocket bridge.

- **Current Status**: Production-ready core with 58% command coverage (35/60 commands implemented).
- **Immediate Goal**: Complete the "Expansion Roadmap" outlined in `REDIS_WASM_PLAN.md`, starting with Sorted Sets and Advanced String Operations.

## 2. Core Architecture

The system uses a hybrid architecture that combines the C-based Redis core (compiled to WASM) with a JavaScript integration layer.

```text
┌─────────────────────────────────────────────────────────────┐
│                    Browser Environment                       │
├─────────────────────────────────────────────────────────────┤
│  JavaScript Layer                                          │
│  ├─ Redis Protocol Parser (RESP)                           │
│  ├─ WebSocket Server                                       │
│  ├─ IndexedDB Persistence                                  │
│  └─ Event Loop Management                                  │
├─────────────────────────────────────────────────────────────┤
│  WASM Module (Compiled Redis Core)                         │
│  ├─ Data Structures (dict, sds, quicklist, etc.)          │
│  ├─ Data Types (string, list, set, hash, zset, stream)     │
│  ├─ Command Processing Engine                              │
│  ├─ Memory Management (zmalloc)                           │
│  └─ Core Utilities                                        │
└─────────────────────────────────────────────────────────────┘
```

- **WASM Core**: Handles raw Redis commands, data structures, and memory management. All system-level dependencies (networking, file I/O) have been removed or stubbed out.
- **JavaScript Layer**: Provides the browser interface for networking (WebSockets), persistence (IndexedDB), and event handling, bridging the gap between the WASM module and the browser environment.

## 3. Agent-Based Workflow

This project is structured around a team of specialized agents. **Your primary role is to act as a coordinator, delegating tasks to the appropriate specialist.** Always state which agent you are using for a given task.

### Agent Delegation Guide

- **`redis-core-engine`**
  - **When to use**: For any work inside the C codebase (`src/*.c`).
  - **Tasks**: Implementing or fixing Redis commands, modifying core data structures (`dict.c`, `sds.c`, `t_zset.c`, etc.), and adapting C-level logic for the WASM environment.
  - **Example**: "To fix the memory safety issues in ZRANGE, I will use the `redis-core-engine` agent."

- **`js-wasm-integration-specialist`**
  - **When to use**: For work on the JavaScript-to-WASM bridge.
  - **Tasks**: Creating JS wrappers for WASM functions, implementing the browser-side WebSocket server, managing IndexedDB persistence, and handling the async event system.
  - **Example**: "To implement the Pub/Sub event system in JavaScript, I will use the `js-wasm-integration-specialist`."

- **`protocol-integration-specialist`**
  - **When to use**: For issues related to the Redis Serialization Protocol (RESP).
  - **Tasks**: Implementing or debugging the JavaScript RESP parser/serializer, ensuring compatibility with Redis clients (`redis-cli`, `node_redis`), and handling protocol-level errors.
  - **Example**: "To ensure the new command's response is correctly formatted for `redis-cli`, I will use the `protocol-integration-specialist`."

- **`memory-management-specialist`**
  - **When to use**: For complex memory-related tasks.
  - **Tasks**: Debugging memory leaks, implementing eviction policies (`evict.c`), optimizing memory allocators (`zmalloc.c`), and responding to browser memory pressure events.
  - **Example**: "To design an efficient LRU eviction policy for the browser, I will use the `memory-management-specialist`."

- **`testing-framework-specialist`**
  - **When to use**: For creating or fixing tests.
  - **Tasks**: Writing unit tests for new C functions, creating integration tests for JS/WASM interactions, developing performance benchmarks, and fixing CI test failures.
  - **Example**: "I have implemented the `APPEND` command. Now, I will use the `testing-framework-specialist` to add comprehensive unit and integration tests."

- **`wasm-build-specialist`**
  - **When to use**: For issues with the build system or compilation process.
  - **Tasks**: Modifying `Makefile.wasm`, troubleshooting Emscripten compiler errors, optimizing build flags, and configuring the CI/CD pipeline.
  - **Example**: "The build is failing with a linker error. I will use the `wasm-build-specialist` to diagnose the issue in `Makefile.wasm`."

- **`package-management-specialist`**
  - **When to use**: For tasks related to software distribution.
  - **Tasks**: Configuring `package.json`, setting up build distributions (ESM, UMD), managing dependencies, and publishing to NPM.
  - **Example**: "To prepare the project for a new NPM release, I will use the `package-management-specialist`."

## 4. Key Files & Directories

- **`REDIS_WASM_PLAN.md`**: The primary source of truth for project goals, architecture, and roadmap. Refer to this document for strategic context.
- **`Makefile.wasm`**: The build configuration for compiling Redis to WebAssembly.
- **`src/`**: The core Redis C source code. Modifications here should use the `redis-core-engine` agent and be wrapped in `#ifdef REDIS_WASM` blocks where appropriate.
- **`wasm/js/`**: The JavaScript integration layer. Work here typically involves the `js-wasm-integration-specialist`.
- **`tests/`**: The testing suites. Use the `testing-framework-specialist` when working in this directory.

## 5. Development Guidelines

- **Conditional Compilation**: All changes to the core C code must be conditionally compiled using `#ifdef REDIS_WASM` to avoid breaking the standard Redis build.
- **Memory Safety**: Be vigilant about memory management. All operations must be safe within the WASM linear memory model and respect browser-imposed limits.
- **Protocol Compatibility**: All changes must maintain compatibility with the RESP protocol to ensure existing Redis clients can connect and operate seamlessly.
- **Testing is Mandatory**: Every new feature or bug fix requires corresponding tests to be added or updated.

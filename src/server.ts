#!/usr/bin/env node
// Local stdio entry point: `npx -y @khalidsaidi/ragmap-mcp`.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { localAsk } from './local.js';
import { createServer } from './tools.js';

await createServer({ ask: localAsk() }).connect(new StdioServerTransport());

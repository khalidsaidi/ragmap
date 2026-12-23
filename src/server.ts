#!/usr/bin/env node
// Local stdio entry point: `npx -y @khalidsaidi/ragmap-mcp`.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { localAsk, localManage, localModels, type Session } from './local.js';
import { createServer } from './tools.js';

// One session for the three: a model or key changed through a tool is what the next question uses.
const session: Session = {};
await createServer({ ask: localAsk({ session }), models: localModels(session), manage: localManage(session) }).connect(new StdioServerTransport());

import { spawn } from 'node:child_process'
import { findCodex, codexEnvironment } from '../bridge/codex.mjs'
try {
  const child=spawn(findCodex(),['-c','forced_login_method="chatgpt"','login'],{stdio:'inherit',env:codexEnvironment()})
  child.on('error',error=>{console.error(error.message);process.exitCode=1})
  child.on('close',code=>{process.exitCode=code||0})
} catch(error) {console.error(error.message);process.exitCode=1}

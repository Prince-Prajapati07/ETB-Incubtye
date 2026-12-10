import {defineConfig} from 'vitest/config';
export default defineConfig({test:{fileParallelism:false,setupFiles:['./tests/setup.ts'],coverage:{provider:'v8',include:['src/app.ts'],reporter:['text','json-summary']}}});

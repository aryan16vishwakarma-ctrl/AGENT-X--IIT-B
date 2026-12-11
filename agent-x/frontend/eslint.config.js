import ts from 'typescript-eslint';
export default [{files:['src/**/*.{ts,tsx}'],languageOptions:{parser:ts.parser},plugins:{'@typescript-eslint':ts.plugin},rules:{'no-debugger':'error','no-constant-condition':'error','@typescript-eslint/no-unused-vars':['error',{argsIgnorePattern:'^_'}]}}];

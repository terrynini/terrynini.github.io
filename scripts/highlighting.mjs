// Keep historical Markdown fences intact. These are display grammars only.
const grammar = (name, patterns) => ({
  name, scopeName: 'source.' + name, patterns: patterns.map(([name, match]) => ({ name, match }))
});
const strings = ['string.quoted', '"(?:""|[^"])*"|\'(?:\'\'|[^\'])*\''];
const numbers = ['constant.numeric', '\\b(?:0[xX][a-fA-F0-9]+|\\d+(?:\\.\\d+)?)\\b'];

export default {
  langAlias: { 'c=': 'c', 'cpp=': 'cpp', 'python=': 'python', x86asm: 'asm' },
  langs: [
    grammar('pseudo', [
      ['comment.line', '(?://|#).*'], strings,
      ['keyword.control', '(?i)\\b(?:if|else|then|end|for|each|to|in|while|do|repeat|until|return|function|procedure|begin|and|not|or|break|continue)\\b'],
      numbers, ['keyword.operator', '(?:<-|:=|[←→≤≥=+*/<>-])']
    ]),
    grammar('hexdump', [
      ['entity.name.label', '^\\s*(?:0x)?[a-fA-F0-9]{4,16}:?'],
      ['string.quoted', '\\|.*\\|'], ['constant.numeric', '\\b[a-fA-F0-9]{2}\\b']
    ]),
    grammar('brainfuck', [
      ['keyword.control', '[\\[\\]]'], ['keyword.operator', '[+<>-]'],
      ['support.function', '[.,]'], ['comment', '[^\\[\\]+<>.,-]+']
    ]),
    grammar('autoit', [
      ['comment.line', ';.*'], strings, ['variable.other', '\\$\\w+'],
      ['constant.language', '@\\w+'], numbers,
      ['keyword.control', '(?i)\\b(?:Func|EndFunc|Local|Global|Dim|Const|If|Then|ElseIf|Else|EndIf|Return|For|In|To|Next|While|WEnd|Do|Until|Select|Switch|Case|Exit|And|Or|Not|True|False)\\b'],
      ['support.function', '\\b\\w+(?=\\s*\\()']
    ])
  ]
};

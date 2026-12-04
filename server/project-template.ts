export function defaultTex(name: string): string {
  return `\\documentclass[12pt,a4paper]{article}\n\\usepackage[UTF8]{ctex}\n\\usepackage{geometry}\n\\geometry{margin=2.5cm}\n\\title{${name.replace(/[{}\\]/g, '')}}\n\\author{TeXloom}\n\\date{\\today}\n\\begin{document}\n\\maketitle\n\\section{开始写作}\n在这里编写你的 LaTeX 文档。\n\\end{document}\n`
}

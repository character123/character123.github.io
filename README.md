# 在线多媒体与文案效率工具箱 (Web Toolbox)

纯前端静态网页应用，无需安装任何后端服务或数据库，数据与图片处理均在本地浏览器中完成。

## 文件说明
- `index.html`：主页面入口（双击即可在浏览器中直接运行）。
- `style.css`：页面与双工具界面样式。
- `word-checker.js`：违禁词检测模块（DFA 前缀树算法、标点符号容错、TXT/JSON 批量导入导出、`localStorage` 本地存储）。
- `watermark-remover.js`：图片智能去水印模块（Exemplar-based 样本块纹理合成算法、原图按住对比预览、PNG 导出）。
- `app.js`：顶部选项卡切换控制逻辑。

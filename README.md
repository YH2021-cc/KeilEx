# KeilEx

**在 VS Code 中打开、编译、配置并同步 Keil MDK-ARM 工程。**

KeilEx 把 Keil µVision 的工程操作、目标选项、项目项管理和 C/C++ 配置搬进 VS Code，同时保留 `.uvprojx` / `.uvoptx` 原文件格式。它不是把 Keil 重新打包，而是在 VS Code 中直接驱动本机 Keil 工具链。

![KeilEx 侧边栏](https://raw.githubusercontent.com/YH2021-cc/KeilEx/main/docs/images/sidebar-project.png)

- 支持 Windows + Keil MDK-ARM（uVision 5）
- 直接读写 `.uvprojx` / `.uvoptx`
- 使用本机 UV4 CLI 编译、重建、清理和下载
- 中文 / English 双语言界面
- 深色 KeilEx 界面，不伪装成 Keil 浅色窗口

---

## 功能总览

| 模块 | 能力 |
| --- | --- |
| 工程 | 打开 / 关闭 `.uvprojx`、自动加载、刷新、外部修改同步 |
| 构建 | 编译、重新构建、清理、下载、取消构建、构建日志 |
| 目标 | 多 Target 切换、当前目标树、目标状态 |
| 侧边栏 | 工程树、全部文件树、文件打开、工程项入口 |
| 魔法棒 | Device / Target / Output / Listing / User / C/C++ / Asm / Linker / Debug / Utilities 十个页签 |
| 项目项 | Target / Group / File 增删改、移动、创建 `.c` + `.h` |
| Keil 同步 | 监听外部修改、保存回写、冲突拦截、Keil 进程检测 |
| IntelliSense | IncludePath / Define 同步到 `c_cpp_properties.json` |
| 工具链 | 自动发现 ARMCC / ARMCLANG、ARM GCC、调试器 DLL |
| 语言 | 中文 / English / 跟随 VS Code |
| 状态栏 | 当前 Target、构建状态、Flash/RAM 使用量 |

---

## 1. 工程与侧边栏

### 打开工程

- 打开包含 `.uvprojx` 的工程目录，KeilEx 会自动检测并加载。
- 也可以从命令面板执行 `KeilEx: 打开 Keil 工程`。
- 在资源管理器中右键 `.uvprojx`，选择 `打开为 Keil 工程`。
- 打开工程后可选择自动切换到工程目录，避免 VS Code 工作区路径不一致。

### 侧边栏

![工程树](https://raw.githubusercontent.com/YH2021-cc/KeilEx/main/docs/images/sidebar-project.png)

侧边栏包含：

- 工程名、工程文件、器件、当前 Target
- **编译 / 重新构建 / 下载** 三个主操作
- 魔法棒、项目项、在 Keil 中打开
- 工程 / 全部文件两种树模式
- 当前目标树：Target → Group → File
- 文件点击直接在编辑器中打开
- 底部 Flash / RAM 使用量、错误数、警告数、构建耗时
- Keil 在线状态

工程树只展示**当前 Target**；切换 Target 后树和文件列表会切换，不会把多个 Target 混在一起。

### 全部文件

![全部文件](https://raw.githubusercontent.com/YH2021-cc/KeilEx/main/docs/images/sidebar-files.png)

`全部文件` 模式从**工程根目录**（包含 `Core` / `Drivers` 的文件夹，而不是只显示 `MDK-ARM`）按实际目录展开，适合快速查找未加入 Keil Group 的源文件和库文件。

---

## 2. 编译、重建与下载

KeilEx 调用本机 `UV4.exe` 执行：

- **编译**：`Build`
- **重新构建**：`Rebuild`
- **清理**：`Clean`
- **下载**：下载到目标芯片

### 构建输出

- 构建过程写入 `KeilEx` 输出面板。
- 解析 Keil 的 `Error(s)` / `Warning(s)`。
- 增量构建不输出 `Program Size` 时，从 `.map` 文件读取 `Total RO/RW Size`。
- 构建中可取消。
- 下载前可选先编译。
- 检测到 UV4 正在运行时会给出提示，避免工程被占用。
- 侧边栏实时显示 FLASH / RAM 已用、总量、百分比。

### 快捷键

| 操作 | 快捷键 |
| --- | --- |
| 编译 | `F7` |
| 重新构建 | `Ctrl+Alt+F7` |
| 下载 | `Ctrl+Alt+D` |
| 魔法棒 | `Ctrl+Alt+O` |

---

## 3. Target 切换

- 侧边栏 Target 下拉列出工程全部目标。
- 当前目标标记为“当前”。
- 切换后工程树、文件列表、魔法棒、C/C++ 配置、构建目标同步切换。
- 有未保存修改时会先提示应用或取消，避免覆盖。

---

## 4. 项目项管理

![项目项](https://raw.githubusercontent.com/YH2021-cc/KeilEx/main/docs/images/items.png)

项目项面板提供三栏：

- **工程目标**：新增、删除、上移、下移、设为当前
- **分组**：新增、删除、上移、下移
- **文件**：添加文件、移除文件、上移、下移

额外能力：

- 搜索文件 / 分组
- 全部文件 / 当前分组切换
- 在工程树中定位文件
- 新建 `.c` + `.h` 文件对并自动加入当前 Group
- 只修改工程引用，不删除磁盘文件

---

## 5. 魔法棒 Options for Target

魔法棒包含 10 个页签，布局与 Keil 目标选项对应，可直接写回 `.uvprojx` / `.uvoptx`。

### Device

![Device](https://raw.githubusercontent.com/YH2021-cc/KeilEx/main/docs/images/options-device.png)

- Software Packs
- Vendor / Device / Toolset
- Search
- Software Pack / Pack / URL

Device 页**只读取当前工程**：切换工程时自动显示该工程的器件和 Pack，不提供本地 Pack 浏览器，也不会把其他器件写进工程。

### Target

![Target](https://raw.githubusercontent.com/YH2021-cc/KeilEx/main/docs/images/options-target.png)

- 晶振、RTOS、SVD
- ARM 编译器：自动列出本机 ARMCC / ARMCLANG
- Use MicroLIB
- Big Endian
- Cross-Module Optimization
- **Floating Point Hardware**
  - 无 FPU：不显示
  - 单精度 FPU：Not Used / Single Precision
  - 双精度 FPU：Not Used / Single Precision / Double Precision
  - 根据工程 `Cpu` 中的 `FPU2`、`FPU3(SFPU)`、`FPU3(DFPU)` 自动判断
- ROM / RAM 存储区表格

### Output

![Output](https://raw.githubusercontent.com/YH2021-cc/KeilEx/main/docs/images/options-output.png)

- 选择对象文件夹
- 可执行文件名
- 创建可执行文件 / 创建库
- 调试信息
- 生成 HEX 文件
- 浏览信息
- 生成批处理文件
- 输出路径显示

### Listing

![Listing](https://raw.githubusercontent.com/YH2021-cc/KeilEx/main/docs/images/options-listing.png)

- 选择列表文件夹
- Page Width / Page Length
- 汇编列表、汇编交叉引用
- C 编译器列表、C 预处理器列表
- 链接器列表及全部子选项
- 链接器列表固定选中

### User

![User](https://raw.githubusercontent.com/YH2021-cc/KeilEx/main/docs/images/options-user.png)

- 编译前运行程序
- 构建 / 重新构建前运行程序
- 构建后运行程序
- 完成后蜂鸣
- 构建后启动调试
- 使用仿真器

### C/C++

![C/C++](https://raw.githubusercontent.com/YH2021-cc/KeilEx/main/docs/images/options-c.png)

- Define / Undefine
- Optimization / Warnings
- Strict ANSI C
- C99 Mode
- GNU extensions
- Optimize for Time
- Enum Container always int
- Plain Char is Signed
- No Auto Includes
- Split Load and Store Multiple
- Read-Only / Read-Write Position Independent
- Thumb Mode
- One ELF Section per Function
- Include Paths：`…` 选择文件夹并加入（与 Keil 一致，写成工程相对路径，可多选）
- Misc Controls
- Compiler control string

英文选项均带中文悬浮说明。

### Asm

![Asm](https://raw.githubusercontent.com/YH2021-cc/KeilEx/main/docs/images/options-asm.png)

- Define / Undefine
- Read-Only / Read-Write Position Independent
- Split Load and Store Multiple
- Use .xo File
- Thumb Mode
- No Auto Includes
- No Warnings
- Include Paths：`…` 选择文件夹并加入（与 Keil 一致，可多选）
- Misc Controls
- Assembler control string

### Linker

![Linker](https://raw.githubusercontent.com/YH2021-cc/KeilEx/main/docs/images/options-linker.png)

- 使用目标对话框存储布局
- X/O Base、R/O Base、R/W Base
- disable Warnings
- Read-Write / Read-Only Position Independent
- Don't Search Standard Libraries
- Report 'might fail' Conditions as Errors
- Scatter File
  - 自动扫描工程目录下全部 `.sct`
  - `…` 选择 Scatter 文件
  - `Edit…` 打开 Scatter 文件
  - 取消“使用目标对话框存储布局”后 Scatter 控件启用
- Linker control string

### Debug

![Debug](https://raw.githubusercontent.com/YH2021-cc/KeilEx/main/docs/images/options-debug.png)

- 使用仿真器 / 使用目标驱动
- 调试器选择：自动扫描本机实际安装的调试器 DLL
- ULINK2/ME、ULINK Pro、ULINKplus、CMSIS-DAP、J-LINK、ST-Link、TI XDS 等
- 启动时加载程序
- 运行到 `main()`
- 初始化文件
- 恢复调试会话设置
- CPU DLL / 参数
- 警告过期可执行文件
- 调试描述、协议、时钟
- 调试器设置弹窗：调试 / 跟踪 / Flash 下载 / 器件包

调试设置中的适配器属性会随 Debug 页当前选择的调试器变化，不再固定为 ST-Link。

没有 `.uvoptx` 的工程（从未在 Keil 中打开或编译过）也会按 Keil 默认状态显示：使用目标驱动、启动时加载程序、运行到 `main()`、恢复调试窗口默认勾选；切换目标生成最小 `.uvoptx` 时会一并写入这些默认值。

Flash 下载设置与 Keil 双向同步：擦除方式（全片 / 扇区 / 不擦除）、编程、校验、复位并运行会从 `.uvoptx` 的驱动注册表 `-FO` 标志读取，修改后写回，下载后可直接运行。

### Utilities

![Utilities](https://raw.githubusercontent.com/YH2021-cc/KeilEx/main/docs/images/options-utilities.png)

- Use Target Driver for Flash Programming
- Use Debug Driver
- Settings
- Update Target before Debugging
- Init File
- Use External Tool for Flash Programming
- Command / Arguments
- Run Independent
- FCARM：
  - Output File
  - Add Output File to Group
  - Image Files Root Folder
  - Generate Listing

---

## 6. Keil 双向同步

- 保存魔法棒或项目项后按 XML 节点原位写回。
- 保留 RTE 组件、未知字段和 Keil 私有节点。
- 监听 `.uvprojx` / `.uvoptx` 的外部修改。
- Keil 或其他编辑器修改工程后，VS Code 侧边栏可自动刷新。
- 当前面板有未保存修改时不会静默覆盖，而是提示冲突。
- 可一键在 Keil 中打开当前工程。
- 检测 UV4 进程运行状态，避免构建/写入冲突。

---

## 7. C/C++ IntelliSense

- 从 Keil 目标读取 `IncludePath` 和 `Define`。
- 写入工作区 `.vscode/c_cpp_properties.json`。
- 为每个 Target 生成独立配置。
- 优先使用 ARM GCC 工具链，避免 ARMCC 头文件与 GCC 标准库混用。
- 命令面板支持手动同步和清理缓存。
- 修改目标、打开工程、切换语言后可自动同步。

---

## 8. 语言与状态栏

### 界面语言

- 简体中文
- English
- 跟随 VS Code

切换方式：

```text
命令面板 → KeilEx: 切换中英文
```

或设置：

```json
"keilStudio.language": "zh"
```

### 状态栏

状态栏显示：

- 当前 Target
- 当前语言
- 构建状态
- Keil 运行状态
- 最近一次构建状态

---

## 9. 自动检测

KeilEx 会尝试自动检测：

- `UV4.exe`
- ARMCC
- ARMCLANG
- ARM GCC（用于 IntelliSense）
- 本机已安装的调试器 DLL
- Keil 安装目录

也可以在设置中手动指定路径。

---

## 10. 其他细节

- **高级 XML**：魔法棒右上角 `</>` 打开 `TargetOption` XML 编辑器，保存前校验 XML，用于覆盖界面未暴露的 Keil 字段。
- **新建文件对**：项目项中可为当前 Group 创建 `.c` + `.h`，自动加入工程，不覆盖已有文件。
- **工程树定位**：在编辑器中右键文件，可在 KeilEx 工程树中定位。
- **取消构建**：构建过程中可从命令面板或侧边栏取消。
- **自动打开工程目录**：可设置打开 `.uvprojx` 时自动切换 VS Code 工作区。
- **构建前冲突检查**：魔法棒或项目项有未保存修改时，构建、下载、切换目标会先提示处理。
- **Keil 进程检测**：按 `keilStudio.keilPollSeconds` 轮询 `UV4.exe`，在状态栏显示在线状态。
- **命令行构建**：按 Windows 规则给每个参数加引号，目标名含空格（如 `Target 1`）也能正确构建；`UV4.exe` 若勾选了“以管理员身份运行”，会自动改用 Shell 方式启动（首次可能出现 UAC 提示）。
- **IntelliSense 同步**：兼容带 BOM / 注释的 `c_cpp_properties.json`；文件损坏时先备份为 `.keilex.bak` 再重建，不会中断同步。

---

## 安装

### 从 VSIX

```powershell
code --install-extension keil-studio-0.5.26.vsix --force
```

或在 VS Code 中：

```text
Extensions → ... → Install from VSIX...
```

### 环境要求

- Windows
- Visual Studio Code 1.85 或更高
- Keil MDK-ARM（uVision 5，`UV4.exe`）
- 建议安装 C/C++ 扩展：`ms-vscode.cpptools`

---

## 快速开始

1. 打开 Keil 工程目录，或打开 `.uvprojx`。
2. 等待 KeilEx 侧边栏加载工程。
3. 使用侧边栏按钮编译、重建、下载。
4. 打开魔法棒调整 Target 选项。
5. 打开项目项管理 Group / File。
6. 需要修改 Target 时从侧边栏下拉切换。
7. 构建后查看 Flash / RAM 和输出面板。

---

## 命令

| 命令 | 说明 |
| --- | --- |
| `KeilEx: 打开 Keil 工程` | 选择并打开 `.uvprojx` |
| `KeilEx: 打开为 Keil 工程` | 从资源管理器右键打开 |
| `KeilEx: 刷新工程` | 重新读取工程文件 |
| `KeilEx: 编译` | UV4 Build |
| `KeilEx: 重新编译` | UV4 Rebuild |
| `KeilEx: 清理` | UV4 Clean |
| `KeilEx: 下载到芯片` | UV4 Download |
| `KeilEx: 取消构建` | 取消当前构建 |
| `KeilEx: 切换目标` | 选择 Target |
| `KeilEx: 魔法棒设置` | 打开 Options for Target |
| `KeilEx: 项目项` | 打开项目项面板 |
| `KeilEx: 在 Keil 中打开` | 启动 uVision |
| `KeilEx: 同步 C/C++ 包含路径` | 写入 `c_cpp_properties.json` |
| `KeilEx: 清理 C/C++ 缓存` | 清理 IntelliSense 缓存 |
| `KeilEx: 切换中英文` | 切换界面语言 |
| `KeilEx: 显示构建输出` | 打开 KeilEx 输出面板 |
| `KeilEx: 关闭工程` | 关闭当前工程 |
| `KeilEx: 在工程树中定位` | 定位当前文件 |

---

## 设置

| 设置 | 默认值 | 说明 |
| --- | --- | --- |
| `keilStudio.uv4Path` | 空 | `UV4.exe` 路径，留空自动检测 |
| `keilStudio.armccPath` | 空 | ARMCC 路径，留空自动检测 |
| `keilStudio.armclangPath` | 空 | ARMCLANG 路径，留空自动检测 |
| `keilStudio.armGccPath` | 空 | ARM GCC 路径，用于 IntelliSense |
| `keilStudio.language` | `zh` | `zh` / `en` / `auto` |
| `keilStudio.buildBeforeDownload` | `true` | 下载前先编译 |
| `keilStudio.showBuildOutput` | `true` | 构建时显示输出面板 |
| `keilStudio.autoRefresh` | `true` | 监听工程文件外部修改 |
| `keilStudio.syncIntelliSense` | `true` | 自动同步 C/C++ 配置 |
| `keilStudio.autoOpenProjectFolder` | `true` | 打开工程时切换工程目录 |
| `keilStudio.warnWhenKeilRunning` | `true` | 检测到 UV4 运行时提示 |
| `keilStudio.keilPollSeconds` | `8` | UV4 进程轮询间隔，`0` 关闭 |

---

## 开发与测试

```powershell
npm install
npm run build
npm test
npm run test:controller
npm run test:webview
npm run test:dist
npm run package
```

输出：

```text
keil-studio-0.5.26.vsix
```

目录：

```text
src/                扩展逻辑
src/keil/           Keil 工程解析、编译、选项、Scatter、调试器
src/ui/             Webview 面板
media/webview/      侧边栏、魔法棒、项目项前端
test/               测试与预览
docs/images/        文档截图
```

---

## 已知限制

- 只支持 Keil MDK-ARM `.uvprojx`，不支持 C51 / C251。
- 编译和下载依赖本机 Keil 安装，不内置编译器。
- 驱动设置中部分 Connect / Reset 行为由 Keil 的 `TargetDriverDllRegistry` 管理，KeilEx 负责界面和可写字段（RAM/算法、Flash 下载选项会写回）。
- C/C++ 语义解析使用 ARM GCC 工具链；实际构建仍使用 ARMCC / ARMCLANG。
- 器件页只显示当前工程信息，不内置完整 Pack 器件树。

---

## License

MIT

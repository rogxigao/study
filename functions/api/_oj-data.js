/* C语言模拟考 OJ 判题数据（由校验脚本生成；每题含参考题解与测试点） */
export const OJ_DATA = {
  "mock1:1": {
    title: "字符变换",
    note: "循环读入 5 个字符，遇到大写字母（A~Z）加 32 转成小写，其余原样 putchar 输出。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    int i;\n    for (i = 0; i < 5; i++) {\n        int c = getchar();\n        if (c == EOF) break;\n        if (c >= 'A' && c <= 'Z') c = c - 'A' + 'a';\n        putchar(c);\n    }\n    putchar('\\n');\n    return 0;\n}",
    tests: [
      { input: "ApPLe\n", expected: "apple\n" },
      { input: "Hello\n", expected: "hello\n" },
      { input: "A1b2C\n", expected: "a1b2c\n" },
      { input: "ZZZZZ\n", expected: "zzzzz\n" },
    ]
  },
  "mock1:2": {
    title: "计算分段函数值",
    note: "三个区间分别计算：x<1 取 x；1≤x<10 取 2x−1；x≥10 取 3x−11，最后 printf(\"%.2f\") 保留两位小数。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    double x, y;\n    if (scanf(\"%lf\", &x) != 1) return 1;\n    if (x < 1) y = x;\n    else if (x < 10) y = 2 * x - 1;\n    else y = 3 * x - 11;\n    printf(\"%.2f\\n\", y);\n    return 0;\n}",
    tests: [
      { input: "0\n", expected: "0.00\n" },
      { input: "-3.25\n", expected: "-3.25\n" },
      { input: "0.5\n", expected: "0.50\n" },
      { input: "1\n", expected: "1.00\n" },
      { input: "5\n", expected: "9.00\n" },
      { input: "10\n", expected: "19.00\n" },
      { input: "12.5\n", expected: "26.50\n" },
    ]
  },
  "mock1:3": {
    title: "求数的位数",
    note: "用 do-while 反复除以 10 并计数，直到商为 0；do-while 能正确处理 n=0 以外的情况，正整数从 1 位起计数。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    int n, count = 0;\n    if (scanf(\"%d\", &n) != 1) return 1;\n    do {\n        count++;\n        n /= 10;\n    } while (n > 0);\n    printf(\"%d\\n\", count);\n    return 0;\n}",
    tests: [
      { input: "349213\n", expected: "6\n" },
      { input: "9\n", expected: "1\n" },
      { input: "100000000\n", expected: "9\n" },
      { input: "123456789\n", expected: "9\n" },
    ]
  },
  "mock1:4": {
    title: "求最大公约数",
    note: "注意输入样例是逗号分隔的「16,24」，scanf 格式串要写成 \"%lld,%lld\"。用辗转相除法：while (n) { t = m % n; m = n; n = t; }，最后 m 就是最大公约数。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    long long m, n;\n    if (scanf(\"%lld,%lld\", &m, &n) != 2) return 1;\n    while (n != 0) {\n        long long t = m % n;\n        m = n;\n        n = t;\n    }\n    printf(\"%lld\\n\", m);\n    return 0;\n}",
    tests: [
      { input: "16,24\n", expected: "8\n" },
      { input: "100,75\n", expected: "25\n" },
      { input: "7,13\n", expected: "1\n" },
      { input: "999999,999999\n", expected: "999999\n" },
      { input: "123456,789012\n", expected: "12\n" },
    ]
  },
  "mock1:5": {
    title: "求各位数和",
    note: "反复用 n%10 取出个位累加，再 n/=10 去掉个位，直到 n 为 0，最后输出累加和。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    int n, sum = 0;\n    if (scanf(\"%d\", &n) != 1) return 1;\n    while (n > 0) {\n        sum += n % 10;\n        n /= 10;\n    }\n    printf(\"%d\\n\", sum);\n    return 0;\n}",
    tests: [
      { input: "126489\n", expected: "30\n" },
      { input: "1\n", expected: "1\n" },
      { input: "999999999\n", expected: "81\n" },
      { input: "1000000000\n", expected: "1\n" },
      { input: "2147483647\n", expected: "46\n" },
    ]
  },
  "mock1:6": {
    title: "20秒后的时间",
    note: "按 \"%d:%d:%d\" 读入时、分、秒，全部换算成秒再加 20，对 86400 取模处理跨天，最后用 \"%02d:%02d:%02d\" 输出。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    int h, m, s;\n    if (scanf(\"%d:%d:%d\", &h, &m, &s) != 3) return 1;\n    int t = (h * 3600 + m * 60 + s + 20) % 86400;\n    printf(\"%02d:%02d:%02d\\n\", t / 3600, (t % 3600) / 60, t % 60);\n    return 0;\n}",
    tests: [
      { input: "15:30:41\n", expected: "15:31:01\n" },
      { input: "23:59:50\n", expected: "00:00:10\n" },
      { input: "0:0:0\n", expected: "00:00:20\n" },
      { input: "9:5:7\n", expected: "09:05:27\n" },
      { input: "12:59:55\n", expected: "13:00:15\n" },
    ]
  },
  "mock1:7": {
    title: "打印矩阵",
    note: "把 3×4 矩阵读进 a[3][4]，输出转置时按列优先：外层 j=0..3（原列），内层 i=0..2（原行），输出 a[i][j]。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    int a[3][4], i, j;\n    for (i = 0; i < 3; i++)\n        for (j = 0; j < 4; j++)\n            if (scanf(\"%d\", &a[i][j]) != 1) return 1;\n    for (j = 0; j < 4; j++) {\n        for (i = 0; i < 3; i++) {\n            if (i) putchar(' ');\n            printf(\"%d\", a[i][j]);\n        }\n        putchar('\\n');\n    }\n    return 0;\n}",
    tests: [
      { input: "1 6 9 3\n1 1 0 2\n1 9 8 9\n", expected: "1 1 1\n6 1 9\n9 0 8\n3 2 9\n" },
      { input: "1 2 3 4\n5 6 7 8\n9 10 11 12\n", expected: "1 5 9\n2 6 10\n3 7 11\n4 8 12\n" },
      { input: "-1 0 3 5\n2 8 -4 7\n6 1 9 0\n", expected: "-1 2 6\n0 8 1\n3 -4 9\n5 7 0\n" },
      { input: "0 0 0 0\n0 0 0 0\n0 0 0 0\n", expected: "0 0 0\n0 0 0\n0 0 0\n0 0 0\n" },
    ]
  },
  "mock1:8": {
    title: "主对角线上的元素之和",
    note: "读入 3×4 矩阵时，只要行列下标相等（i==j，即 a[0][0]、a[1][1]、a[2][2]）就把元素累加到 sum，最后输出。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    int a[3][4], i, j, sum = 0;\n    for (i = 0; i < 3; i++)\n        for (j = 0; j < 4; j++) {\n            if (scanf(\"%d\", &a[i][j]) != 1) return 1;\n            if (i == j) sum += a[i][j];\n        }\n    printf(\"%d\\n\", sum);\n    return 0;\n}",
    tests: [
      { input: "1 2 3 4\n5 6 7 8\n9 10 11 12\n", expected: "18\n" },
      { input: "1 1 1 1\n1 1 1 1\n1 1 1 1\n", expected: "3\n" },
      { input: "-5 2 3 4\n5 0 7 8\n9 10 -11 12\n", expected: "-16\n" },
      { input: "10 20 30 40\n50 60 70 80\n90 100 110 120\n", expected: "180\n" },
      { input: "0 1 1 1\n1 0 1 1\n1 1 0 1\n", expected: "0\n" },
    ]
  },
  "mock1:10": {
    title: "找矩阵中的鞍点",
    note: "对每一行找出最大值所在的列 cmax，再检查这一列里它是不是最小值；3×4 全扫一遍，找到就输出并结束，都找不到输出 NO。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    int a[3][4], i, j, k;\n    for (i = 0; i < 3; i++)\n        for (j = 0; j < 4; j++)\n            if (scanf(\"%d\", &a[i][j]) != 1) return 1;\n    for (i = 0; i < 3; i++) {\n        int cmax = 0;\n        for (j = 1; j < 4; j++)\n            if (a[i][j] > a[i][cmax]) cmax = j;\n        int ok = 1;\n        for (k = 0; k < 3; k++)\n            if (a[k][cmax] < a[i][cmax]) { ok = 0; break; }\n        if (ok) {\n            printf(\"%d\\n\", a[i][cmax]);\n            return 0;\n        }\n    }\n    printf(\"NO\\n\");\n    return 0;\n}",
    tests: [
      { input: "87  90  110  98\n70  97  210  65\n99  45  120  30\n", expected: "110\n" },
      { input: "1 2 3 4\n5 6 7 0\n8 9 10 11\n", expected: "NO\n" },
      { input: "3 1 2 4\n5 6 9 8\n7 10 11 12\n", expected: "4\n" },
      { input: "10 20 15 30\n40 50 25 60\n70 80 35 90\n", expected: "30\n" },
      { input: "-5 -2 -9 -1\n-8 -3 -7 -4\n-6 -10 -11 -12\n", expected: "NO\n" },
    ]
  },
  "mock1:11": {
    title: "打印图案",
    note: "共 2n−1 行。第 i 行的数字个数 k 先由 1 增到 n 再减回 1；左侧空格数为 |n−i|；每行输出 1→k 再输出 k−1→1，行末不要多余空格。",
    solution: "#include <stdio.h>\n#include <stdlib.h>\n\nint main(void) {\n    int n, i, j;\n    if (scanf(\"%d\", &n) != 1) return 1;\n    for (i = 1; i <= 2 * n - 1; i++) {\n        int k = i <= n ? i : 2 * n - i;\n        for (j = 0; j < abs(n - i); j++) putchar(' ');\n        for (j = 1; j <= k; j++) printf(\"%d\", j);\n        for (j = k - 1; j >= 1; j--) printf(\"%d\", j);\n        putchar('\\n');\n    }\n    return 0;\n}",
    tests: [
      { input: "1\n", expected: "1\n" },
      { input: "2\n", expected: " 1\n121\n 1\n" },
      { input: "4\n", expected: "   1\n  121\n 12321\n1234321\n 12321\n  121\n   1\n" },
      { input: "9\n", expected: "        1\n       121\n      12321\n     1234321\n    123454321\n   12345654321\n  1234567654321\n 123456787654321\n12345678987654321\n 123456787654321\n  1234567654321\n   12345654321\n    123454321\n     1234321\n      12321\n       121\n        1\n" },
    ]
  },
  "mock1:12": {
    title: "勾股数",
    note: "按 a 从小到大、b 从小到大、c 从小到大三层循环枚举，满足 a≤b≤c、a²+b²=c² 就输出，天然满足题目排序要求。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    int n, a, b, c;\n    if (scanf(\"%d\", &n) != 1) return 1;\n    for (a = 1; a <= n; a++)\n        for (b = a; b <= n; b++)\n            for (c = b; c <= n; c++)\n                if (a * a + b * b == c * c)\n                    printf(\"%d %d %d\\n\", a, b, c);\n    return 0;\n}",
    tests: [
      { input: "16\n", expected: "3 4 5\n5 12 13\n6 8 10\n9 12 15\n" },
      { input: "5\n", expected: "3 4 5\n" },
      { input: "10\n", expected: "3 4 5\n6 8 10\n" },
      { input: "30\n", expected: "3 4 5\n5 12 13\n6 8 10\n7 24 25\n8 15 17\n9 12 15\n10 24 26\n12 16 20\n15 20 25\n18 24 30\n20 21 29\n" },
    ]
  },
  "mock1:15": {
    title: "公司招聘",
    note: "读入年龄和性别字符（%d %c 会自动跳过空格），条件写成 age>=18 && age<55 && sex=='W'，满足输出 YES，否则 NO。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    int age;\n    char sex;\n    if (scanf(\"%d %c\", &age, &sex) != 2) return 1;\n    printf(\"%s\\n\", (age >= 18 && age < 55 && sex == 'W') ? \"YES\" : \"NO\");\n    return 0;\n}",
    tests: [
      { input: "20 M\n", expected: "NO\n" },
      { input: "20 W\n", expected: "YES\n" },
      { input: "18 W\n", expected: "YES\n" },
      { input: "55 W\n", expected: "NO\n" },
      { input: "17 W\n", expected: "NO\n" },
    ]
  },
  "mock1:17": {
    title: "不要BAD",
    note: "每轮从左上到右下找第一个横向的 BAD（行优先保证最靠上、同排最靠左），把它三格清空，再让这三列上方的格子整体下落（把每列非空格子压到最底部），累计次数直到找不到 BAD。N≤20 直接模拟即可。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    int n, i, j, k, count = 0;\n    char g[20][20];\n    if (scanf(\"%d\", &n) != 1) return 1;\n    for (i = 0; i < n; i++) {\n        char row[25];\n        if (scanf(\"%s\", row) != 1) return 1;\n        for (j = 0; j < n; j++) g[i][j] = row[j];\n    }\n    for (;;) {\n        int fr = -1, fc = -1;\n        for (i = 0; i < n && fr < 0; i++)\n            for (j = 0; j + 2 < n; j++)\n                if (g[i][j] == 'B' && g[i][j + 1] == 'A' && g[i][j + 2] == 'D') {\n                    fr = i; fc = j; break;\n                }\n        if (fr < 0) break;\n        count++;\n        for (k = 0; k < 3; k++) {\n            int col = fc + k, w = n - 1;\n            g[fr][col] = 0;\n            for (i = n - 1; i >= 0; i--) {\n                if (g[i][col] != 0) {\n                    char ch = g[i][col];\n                    g[i][col] = 0;\n                    g[w--][col] = ch;\n                }\n            }\n        }\n    }\n    printf(\"%d\\n\", count);\n    return 0;\n}",
    tests: [
      { input: "4\nDADD\nDADB\nBBAD\nBADD\n", expected: "3\n" },
      { input: "3\nBAD\nAAA\nAAA\n", expected: "1\n" },
      { input: "3\nABC\nDEF\nGHI\n", expected: "0\n" },
      { input: "3\nBAD\nBAD\nBAD\n", expected: "3\n" },
      { input: "4\nDBAD\nABAD\nBADB\nAAAA\n", expected: "3\n" },
      { input: "5\nDABAD\nBBADB\nABADD\nBADAA\nDDDAD\n", expected: "4\n" },
    ]
  },
  "mock2:1": {
    title: "正负奇偶判断",
    note: "读入整数 x，先按 x>0 输出 positive 或 negative，再按 x%2!=0 输出 odd 或 even，两行之间用换行分隔。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    int x;\n    if (scanf(\"%d\", &x) != 1) return 1;\n    printf(\"%s\\n\", x > 0 ? \"positive\" : \"negative\");\n    printf(\"%s\\n\", (x % 2 != 0) ? \"odd\" : \"even\");\n    return 0;\n}",
    tests: [
      { input: "-43\n", expected: "negative\nodd\n" },
      { input: "7\n", expected: "positive\nodd\n" },
      { input: "8\n", expected: "positive\neven\n" },
      { input: "-100\n", expected: "negative\neven\n" },
    ]
  },
  "mock2:2": {
    title: "计算分段函数值",
    note: "三个区间分别计算：x<1 取 x；1≤x<10 取 2x−1；x≥10 取 3x−11，最后 printf(\"%.2f\") 保留两位小数。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    double x, y;\n    if (scanf(\"%lf\", &x) != 1) return 1;\n    if (x < 1) y = x;\n    else if (x < 10) y = 2 * x - 1;\n    else y = 3 * x - 11;\n    printf(\"%.2f\\n\", y);\n    return 0;\n}",
    tests: [
      { input: "0\n", expected: "0.00\n" },
      { input: "-3.25\n", expected: "-3.25\n" },
      { input: "0.5\n", expected: "0.50\n" },
      { input: "1\n", expected: "1.00\n" },
      { input: "5\n", expected: "9.00\n" },
      { input: "10\n", expected: "19.00\n" },
      { input: "12.5\n", expected: "26.50\n" },
    ]
  },
  "mock2:3": {
    title: "求各位数和",
    note: "反复用 n%10 取出个位累加，再 n/=10 去掉个位，直到 n 为 0，最后输出累加和。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    int n, sum = 0;\n    if (scanf(\"%d\", &n) != 1) return 1;\n    while (n > 0) {\n        sum += n % 10;\n        n /= 10;\n    }\n    printf(\"%d\\n\", sum);\n    return 0;\n}",
    tests: [
      { input: "126489\n", expected: "30\n" },
      { input: "1\n", expected: "1\n" },
      { input: "999999999\n", expected: "81\n" },
      { input: "1000000000\n", expected: "1\n" },
      { input: "2147483647\n", expected: "46\n" },
    ]
  },
  "mock2:4": {
    title: "计算成绩平均分",
    note: "循环读 10 个 double 成绩累加，最后除以 10，用 \"%.2f\" 输出平均分。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    double x, sum = 0;\n    int i;\n    for (i = 0; i < 10; i++) {\n        if (scanf(\"%lf\", &x) != 1) return 1;\n        sum += x;\n    }\n    printf(\"%.2f\\n\", sum / 10);\n    return 0;\n}",
    tests: [
      { input: "50 60 70 80 90 90 80 70 60 50\n", expected: "70.00\n" },
      { input: "100 100 100 100 100 100 100 100 100 100\n", expected: "100.00\n" },
      { input: "85.5 92.5 76 88 90 67.5 71 95 80 64.5\n", expected: "81.00\n" },
      { input: "0 0 0 0 0 0 0 0 0 0\n", expected: "0.00\n" },
    ]
  },
  "mock2:5": {
    title: "前一个和后一个字符",
    note: "读入一个字符：不是 '0'~'9' 输出 error；是 '0' 输出 first 1；是 '9' 输出 8 last；其余输出 (c-1) 空格 (c+1)。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    int c = getchar();\n    if (c == EOF) return 1;\n    if (c < '0' || c > '9') printf(\"error\\n\");\n    else if (c == '0') printf(\"first 1\\n\");\n    else if (c == '9') printf(\"8 last\\n\");\n    else printf(\"%c %c\\n\", c - 1, c + 1);\n    return 0;\n}",
    tests: [
      { input: "0\n", expected: "first 1\n" },
      { input: "9\n", expected: "8 last\n" },
      { input: "5\n", expected: "4 6\n" },
      { input: "8\n", expected: "7 9\n" },
      { input: "a\n", expected: "error\n" },
    ]
  },
  "mock2:6": {
    title: "所有数字之和",
    note: "按题目给出的骨架实现 sum(n)：循环取个位累加再除以 10；main 里读入 n 后输出 sum(n)。",
    solution: "#include <stdio.h>\n\nint sum(int n) {\n    int s = 0;\n    while (n > 0) {\n        s += n % 10;\n        n /= 10;\n    }\n    return s;\n}\n\nint main(void) {\n    int n;\n    if (scanf(\"%d\", &n) != 1) return 1;\n    printf(\"%d\\n\", sum(n));\n    return 0;\n}",
    tests: [
      { input: "123\n", expected: "6\n" },
      { input: "0\n", expected: "0\n" },
      { input: "126489\n", expected: "30\n" },
      { input: "999999999\n", expected: "81\n" },
      { input: "2147483647\n", expected: "46\n" },
    ]
  },
  "mock2:7": {
    title: "分期还款（加强版）",
    note: "先判断能否还清：p − d×r ≤ 0 时利息都还不上（或恰好相等），输出 God；否则直接套公式 m = log(p/(p−d*r)) / log(1+r)，用 \"%.1f\" 输出，记得 #include <math.h>（链接时加 -lm）。",
    solution: "#include <stdio.h>\n#include <math.h>\n\nint main(void) {\n    double d, p, r;\n    if (scanf(\"%lf %lf %lf\", &d, &p, &r) != 3) return 1;\n    if (p - d * r <= 0) {\n        printf(\"God\\n\");\n        return 0;\n    }\n    double m = log(p / (p - d * r)) / log(1 + r);\n    printf(\"%.1f\\n\", m);\n    return 0;\n}",
    tests: [
      { input: "50 50 0.01\n", expected: "1.0\n" },
      { input: "1000 100 0.005\n", expected: "10.3\n" },
      { input: "12000 1000 0.01\n", expected: "12.8\n" },
      { input: "100 1 0.02\n", expected: "God\n" },
      { input: "5000 50 0.01\n", expected: "God\n" },
    ]
  },
  "mock2:8": {
    title: "打印三角形",
    note: "上半部分 i=1..n：先打 n−i 个空格再打 i 个 *；下半部分 i=n−1..1 同理，共 2n−1 行。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    int n, i, j;\n    if (scanf(\"%d\", &n) != 1) return 1;\n    for (i = 1; i <= n; i++) {\n        for (j = 0; j < n - i; j++) putchar(' ');\n        for (j = 0; j < i; j++) putchar('*');\n        putchar('\\n');\n    }\n    for (i = n - 1; i >= 1; i--) {\n        for (j = 0; j < n - i; j++) putchar(' ');\n        for (j = 0; j < i; j++) putchar('*');\n        putchar('\\n');\n    }\n    return 0;\n}",
    tests: [
      { input: "1\n", expected: "*\n" },
      { input: "2\n", expected: " *\n**\n *\n" },
      { input: "3\n", expected: "  *\n **\n***\n **\n  *\n" },
      { input: "5\n", expected: "    *\n   **\n  ***\n ****\n*****\n ****\n  ***\n   **\n    *\n" },
    ]
  },
  "mock2:9": {
    title: "字母分类统计",
    note: "用 getchar 循环读到 '\\n' 或 EOF 为止，依次判断：字母（大小写）、数字、空格，其余计入其它，最后输出四个计数。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    int c, letters = 0, digits = 0, spaces = 0, others = 0;\n    while ((c = getchar()) != EOF && c != '\\n') {\n        if ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z')) letters++;\n        else if (c >= '0' && c <= '9') digits++;\n        else if (c == ' ') spaces++;\n        else others++;\n    }\n    printf(\"%d %d %d %d\\n\", letters, digits, spaces, others);\n    return 0;\n}",
    tests: [
      { input: "ABC 456!\n", expected: "3 3 1 1\n" },
      { input: "Hello, World! 2026\n", expected: "10 4 2 2\n" },
      { input: "   \n", expected: "0 0 3 0\n" },
      { input: "!@#$%^&*()\n", expected: "0 0 0 10\n" },
    ]
  },
  "mock2:10": {
    title: "求素数",
    note: "本题没有输入。对 2~200 的每个数试除到 √i（j*j<=i），没有因子就是素数，每行输出一个。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    int i, j;\n    for (i = 2; i <= 200; i++) {\n        int prime = 1;\n        for (j = 2; j * j <= i; j++)\n            if (i % j == 0) { prime = 0; break; }\n        if (prime) printf(\"%d\\n\", i);\n    }\n    return 0;\n}",
    tests: [
      { input: "", expected: "2\n3\n5\n7\n11\n13\n17\n19\n23\n29\n31\n37\n41\n43\n47\n53\n59\n61\n67\n71\n73\n79\n83\n89\n97\n101\n103\n107\n109\n113\n127\n131\n137\n139\n149\n151\n157\n163\n167\n173\n179\n181\n191\n193\n197\n199\n" },
    ]
  },
  "mock2:11": {
    title: "勾股数",
    note: "按 a 从小到大、b 从小到大、c 从小到大三层循环枚举，满足 a≤b≤c、a²+b²=c² 就输出，天然满足题目排序要求。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    int n, a, b, c;\n    if (scanf(\"%d\", &n) != 1) return 1;\n    for (a = 1; a <= n; a++)\n        for (b = a; b <= n; b++)\n            for (c = b; c <= n; c++)\n                if (a * a + b * b == c * c)\n                    printf(\"%d %d %d\\n\", a, b, c);\n    return 0;\n}",
    tests: [
      { input: "16\n", expected: "3 4 5\n5 12 13\n6 8 10\n9 12 15\n" },
      { input: "5\n", expected: "3 4 5\n" },
      { input: "10\n", expected: "3 4 5\n6 8 10\n" },
      { input: "30\n", expected: "3 4 5\n5 12 13\n6 8 10\n7 24 25\n8 15 17\n9 12 15\n10 24 26\n12 16 20\n15 20 25\n18 24 30\n20 21 29\n" },
    ]
  },
  "mock2:12": {
    title: "统计不同数字的个数",
    note: "读入 20 个整数存入数组，对每个数检查它前面是否出现过，没出现过计数加 1，最后输出计数。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    int a[20], i, j, count = 0;\n    for (i = 0; i < 20; i++)\n        if (scanf(\"%d\", &a[i]) != 1) return 1;\n    for (i = 0; i < 20; i++) {\n        int seen = 0;\n        for (j = 0; j < i; j++)\n            if (a[j] == a[i]) { seen = 1; break; }\n        if (!seen) count++;\n    }\n    printf(\"%d\\n\", count);\n    return 0;\n}",
    tests: [
      { input: "70  5  14  22  19  2  99  67  13  66  5  93  44  38  22  11  39  22  33  11\n", expected: "16\n" },
      { input: "7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7 7\n", expected: "1\n" },
      { input: "1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20\n", expected: "20\n" },
      { input: "-1 -1 0 0 2 2 -1 5 5 5 7 8 9 10 11 12 13 14 15 16\n", expected: "14\n" },
    ]
  },
  "mock2:15": {
    title: "判断直线平行",
    note: "两条直线的方向向量分别为 (x2−x1, y2−y1) 和 (x4−x3, y4−y3)，叉积为 0 即平行：(x2−x1)*(y4−y3) − (y2−y1)*(x4−x3) == 0，坐标乘积用 long long 防溢出。",
    solution: "#include <stdio.h>\n\nint main(void) {\n    long long x1, y1, x2, y2, x3, y3, x4, y4;\n    if (scanf(\"%lld %lld %lld %lld %lld %lld %lld %lld\",\n              &x1, &y1, &x2, &y2, &x3, &y3, &x4, &y4) != 8) return 1;\n    long long cross = (x2 - x1) * (y4 - y3) - (y2 - y1) * (x4 - x3);\n    printf(\"%s\\n\", cross == 0 ? \"YES\" : \"NO\");\n    return 0;\n}",
    tests: [
      { input: "1 1 2 2\n1 0 2 1\n", expected: "YES\n" },
      { input: "0 0 0 5\n3 0 3 5\n", expected: "YES\n" },
      { input: "0 0 1 0\n0 0 0 1\n", expected: "NO\n" },
      { input: "0 0 3 1\n0 0 1 3\n", expected: "NO\n" },
      { input: "-10 -10 10 10\n-5 5 5 -5\n", expected: "NO\n" },
    ]
  },
  "mock2:17": {
    title: "身份证编码",
    note: "按字符串读入前 17 位，长度不是 17 输出 ERROR；否则从左到右第 i 位（i=0..16）乘 2^(17−i) 累加得 S，C=(12−S%11)%11，C 为 10 时输出 X，拼在末尾。",
    solution: "#include <stdio.h>\n#include <string.h>\n\nint main(void) {\n    char s[100];\n    if (scanf(\"%s\", s) != 1) return 1;\n    int len = (int)strlen(s), i;\n    int ok = (len == 17);\n    for (i = 0; ok && i < 17; i++)\n        if (s[i] < '0' || s[i] > '9') ok = 0;\n    if (!ok) {\n        printf(\"ERROR\\n\");\n        return 0;\n    }\n    int sum = 0;\n    for (i = 0; i < 17; i++)\n        sum += (s[i] - '0') * (1 << (17 - i));\n    int c = (12 - sum % 11) % 11;\n    printf(\"%s%c\\n\", s, c == 10 ? 'X' : (char)('0' + c));\n    return 0;\n}",
    tests: [
      { input: "11010519491231002\n", expected: "11010519491231002X\n" },
      { input: "44052418800101001\n", expected: "440524188001010014\n" },
      { input: "00000000000000000\n", expected: "000000000000000001\n" },
      { input: "1101051949123100\n", expected: "ERROR\n" },
      { input: "110105194912310021\n", expected: "ERROR\n" },
    ]
  },
  "mock3:1": {
    title: "求圆面积",
    note: "π 取 3.14159，面积 = 3.14159 * r * r，用 %.2f 输出保留两位小数。",
    solution: "#include <stdio.h>\n#define PI 3.14159\nint main(void){\n    double r;\n    if(scanf(\"%lf\",&r)!=1) return 1;\n    printf(\"%.2f\\n\", PI*r*r);\n    return 0;\n}\n",
    tests: [
      { input: "65.2\n", expected: "13355.02\n" },
      { input: "1\n", expected: "3.14\n" },
      { input: "2.5\n", expected: "19.63\n" },
      { input: "0\n", expected: "0.00\n" },
      { input: "10\n", expected: "314.16\n" }
    ]
  },
  "mock3:2": {
    title: "计算摄氏温度值",
    note: "摄氏 = 5.0/9.0*(华氏-32)，%.2f 保留两位小数，注意用浮点除法 5.0/9.0。",
    solution: "#include <stdio.h>\nint main(void){\n    double f;\n    if(scanf(\"%lf\",&f)!=1) return 1;\n    printf(\"%.2f\\n\", 5.0/9.0*(f-32));\n    return 0;\n}\n",
    tests: [
      { input: "100\n", expected: "37.78\n" },
      { input: "32\n", expected: "0.00\n" },
      { input: "212\n", expected: "100.00\n" },
      { input: "0\n", expected: "-17.78\n" },
      { input: "-40\n", expected: "-40.00\n" }
    ]
  },
  "mock3:3": {
    title: "数的排序",
    note: "输入逗号分隔的三个整数，scanf 格式串写 \"%d,%d,%d\"，排序后仍用逗号分隔输出。",
    solution: "#include <stdio.h>\nint main(void){\n    int a,b,c,t;\n    if(scanf(\"%d,%d,%d\",&a,&b,&c)!=3) return 1;\n    if(a>b){t=a;a=b;b=t;}\n    if(a>c){t=a;a=c;c=t;}\n    if(b>c){t=b;b=c;c=t;}\n    printf(\"%d,%d,%d\\n\",a,b,c);\n    return 0;\n}\n",
    tests: [
      { input: "65,45,90\n", expected: "45,65,90\n" },
      { input: "3,2,1\n", expected: "1,2,3\n" },
      { input: "1,1,1\n", expected: "1,1,1\n" },
      { input: "5,9,7\n", expected: "5,7,9\n" },
      { input: "-3,0,-8\n", expected: "-8,-3,0\n" }
    ]
  },
  "mock3:7": {
    title: "数的整除",
    note: "循环读 5 个整数，逐个判断能否被 27 整除，能输出 YES 否则 NO，一行一个。",
    solution: "#include <stdio.h>\nint main(void){\n    int i,x;\n    for(i=0;i<5;i++){\n        if(scanf(\"%d\",&x)!=1) return 1;\n        if(x%27==0) printf(\"YES\\n\");\n        else printf(\"NO\\n\");\n    }\n    return 0;\n}\n",
    tests: [
      { input: "8 27 17577 325 54\n", expected: "NO\nYES\nYES\nNO\nYES\n" },
      { input: "0 27 54 -27 100\n", expected: "YES\nYES\nYES\nYES\nNO\n" }
    ]
  },
  "mock3:8": {
    title: "计算阶乘",
    note: "n<12，用 long long 累乘 1..n 输出 n!。",
    solution: "#include <stdio.h>\nint main(void){\n    int n,i; long long f=1;\n    if(scanf(\"%d\",&n)!=1) return 1;\n    for(i=1;i<=n;i++) f*=i;\n    printf(\"%lld\\n\",f);\n    return 0;\n}\n",
    tests: [
      { input: "3\n", expected: "6\n" },
      { input: "1\n", expected: "1\n" },
      { input: "5\n", expected: "120\n" },
      { input: "10\n", expected: "3628800\n" },
      { input: "11\n", expected: "39916800\n" }
    ]
  },
  "mock3:12": {
    title: "计算数列和",
    note: "数列 2/1, 3/2, 5/3, 8/5, 13/8, 21/13 ... 分子分母按斐波那契推进；用 double 累加前 n 项，%.4f 输出。",
    solution: "#include <stdio.h>\nint main(void){\n    int n,i;\n    double a=2,b=1,sum=0,t;\n    if(scanf(\"%d\",&n)!=1) return 1;\n    for(i=1;i<=n;i++){\n        sum += a/b;\n        t = a; a = a + b; b = t;\n    }\n    printf(\"%.4f\\n\",sum);\n    return 0;\n}\n",
    tests: [
      { input: "20\n", expected: "32.6603\n" },
      { input: "1\n", expected: "2.0000\n" },
      { input: "2\n", expected: "3.5000\n" },
      { input: "6\n", expected: "10.0071\n" },
      { input: "10\n", expected: "16.4799\n" }
    ]
  },
  "mock3:13": {
    title: "百万富翁",
    note: "每天给 m 元(m*100 分)，对方第 i 天要 2^(i-1) 分；累计付出 m*100*i 分、累计收到 (2^i -1) 分，求第一次收>付的天数 i。",
    solution: "#include <stdio.h>\nint main(void){\n    double m;\n    int i;\n    long long pay=0, get=0, pw=1;\n    if(scanf(\"%lf\",&m)!=1) return 1;\n    for(i=1;i<=30;i++){\n        pay += (long long)(m*100);\n        get += pw;\n        if(get > pay){ printf(\"%d\\n\", i); return 0; }\n        pw *= 2;\n    }\n    return 0;\n}\n",
    tests: [
      { input: "100\n", expected: "18\n" },
      { input: "10\n", expected: "14\n" },
      { input: "1\n", expected: "10\n" },
      { input: "1000\n", expected: "22\n" }
    ]
  },
  "mock4:2": {
    title: "打印菱形图案",
    note: "输入 n(n<30)，输出 2*n+1 行居中星号菱形，右边不留多余空格。",
    solution: "#include <stdio.h>\nint main(void){\n    int n,i,j,k;\n    if(scanf(\"%d\",&n)!=1) return 1;\n    for(i=1;i<=2*n+1;i++){\n        int row = (i<=n+1)? i : (2*n+2-i);\n        int spaces = n + 1 - row;\n        int stars = 2*row - 1;\n        for(j=0;j<spaces;j++) putchar(' ');\n        for(k=0;k<stars;k++) putchar('*');\n        putchar('\\n');\n    }\n    return 0;\n}\n",
    tests: [
      { input: "2\n", expected: "  *\n ***\n*****\n ***\n  *\n" },
      { input: "1\n", expected: " *\n***\n *\n" },
      { input: "3\n", expected: "   *\n  ***\n *****\n*******\n *****\n  ***\n   *\n" }
    ]
  },
  "mock4:6": {
    title: "自由落体",
    note: "第 1 次落地共 100 米、弹起 50 米；第 n 次落地时总路程与第 n 次弹起高度均以 %.3f 输出，空格分隔。",
    solution: "#include <stdio.h>\nint main(void){\n    int n,i;\n    double h=100.0, sum=0.0;\n    if(scanf(\"%d\",&n)!=1) return 1;\n    for(i=1;i<=n;i++){\n        sum += h;          /* 本次下落 */\n        h /= 2;            /* 弹起高度 */\n        if(i<n) sum += h;  /* 再次下落 */\n    }\n    printf(\"%.3f %.3f\\n\", sum, h);\n    return 0;\n}\n",
    tests: [
      { input: "1\n", expected: "100.000 50.000\n" },
      { input: "2\n", expected: "200.000 25.000\n" },
      { input: "3\n", expected: "250.000 12.500\n" },
      { input: "5\n", expected: "287.500 3.125\n" }
    ]
  },
  "mock4:7": {
    title: "找满足要求的数字",
    note: "遍历 1..9999，筛选能被 7 整除且至少有一位数字是 5 的数，一行一个。",
    solution: "#include <stdio.h>\nint has5(int x){\n    while(x>0){ if(x%10==5) return 1; x/=10; }\n    return 0;\n}\nint main(void){\n    int i;\n    for(i=1;i<=9999;i++)\n        if(i%7==0 && has5(i)) printf(\"%d\\n\", i);\n    return 0;\n}\n",
    tests: [
      { input: "", expected: "35\n56\n105\n154\n175\n245\n252\n259\n315\n350\n357\n385\n455\n504\n511\n518\n525\n532\n539\n546\n553\n560\n567\n574\n581\n588\n595\n651\n658\n665\n735\n756\n805\n854\n875\n945\n952\n959\n1015\n1050\n1057\n1085\n1155\n1225\n1253\n1295\n1351\n1358\n1365\n1435\n1456\n1505\n1512\n1519\n1526\n1533\n1540\n1547\n1554\n1561\n1568\n1575\n1582\n1589\n1596\n1645\n1652\n1659\n1715\n1750\n1757\n1785\n1855\n1925\n1953\n1995\n2051\n2058\n2065\n2135\n2156\n2205\n2254\n2275\n2345\n2352\n2359\n2415\n2450\n2457\n2485\n2506\n2513\n2520\n2527\n2534\n2541\n2548\n2555\n2562\n2569\n2576\n2583\n2590\n2597\n2625\n2653\n2695\n2751\n2758\n2765\n2835\n2856\n2905\n2954\n2975\n3045\n3052\n3059\n3115\n3150\n3157\n3185\n3255\n3325\n3353\n3395\n3451\n3458\n3465\n3500\n3507\n3514\n3521\n3528\n3535\n3542\n3549\n3556\n3563\n3570\n3577\n3584\n3591\n3598\n3605\n3654\n3675\n3745\n3752\n3759\n3815\n3850\n3857\n3885\n3955\n4025\n4053\n4095\n4151\n4158\n4165\n4235\n4256\n4305\n4354\n4375\n4445\n4452\n4459\n4501\n4508\n4515\n4522\n4529\n4536\n4543\n4550\n4557\n4564\n4571\n4578\n4585\n4592\n4599\n4655\n4725\n4753\n4795\n4851\n4858\n4865\n4935\n4956\n5005\n5012\n5019\n5026\n5033\n5040\n5047\n5054\n5061\n5068\n5075\n5082\n5089\n5096\n5103\n5110\n5117\n5124\n5131\n5138\n5145\n5152\n5159\n5166\n5173\n5180\n5187\n5194\n5201\n5208\n5215\n5222\n5229\n5236\n5243\n5250\n5257\n5264\n5271\n5278\n5285\n5292\n5299\n5306\n5313\n5320\n5327\n5334\n5341\n5348\n5355\n5362\n5369\n5376\n5383\n5390\n5397\n5404\n5411\n5418\n5425\n5432\n5439\n5446\n5453\n5460\n5467\n5474\n5481\n5488\n5495\n5502\n5509\n5516\n5523\n5530\n5537\n5544\n5551\n5558\n5565\n5572\n5579\n5586\n5593\n5600\n5607\n5614\n5621\n5628\n5635\n5642\n5649\n5656\n5663\n5670\n5677\n5684\n5691\n5698\n5705\n5712\n5719\n5726\n5733\n5740\n5747\n5754\n5761\n5768\n5775\n5782\n5789\n5796\n5803\n5810\n5817\n5824\n5831\n5838\n5845\n5852\n5859\n5866\n5873\n5880\n5887\n5894\n5901\n5908\n5915\n5922\n5929\n5936\n5943\n5950\n5957\n5964\n5971\n5978\n5985\n5992\n5999\n6055\n6125\n6153\n6195\n6251\n6258\n6265\n6335\n6356\n6405\n6454\n6475\n6503\n6510\n6517\n6524\n6531\n6538\n6545\n6552\n6559\n6566\n6573\n6580\n6587\n6594\n6615\n6650\n6657\n6685\n6755\n6825\n6853\n6895\n6951\n6958\n6965\n7035\n7056\n7105\n7154\n7175\n7245\n7252\n7259\n7315\n7350\n7357\n7385\n7455\n7504\n7511\n7518\n7525\n7532\n7539\n7546\n7553\n7560\n7567\n7574\n7581\n7588\n7595\n7651\n7658\n7665\n7735\n7756\n7805\n7854\n7875\n7945\n7952\n7959\n8015\n8050\n8057\n8085\n8155\n8225\n8253\n8295\n8351\n8358\n8365\n8435\n8456\n8505\n8512\n8519\n8526\n8533\n8540\n8547\n8554\n8561\n8568\n8575\n8582\n8589\n8596\n8645\n8652\n8659\n8715\n8750\n8757\n8785\n8855\n8925\n8953\n8995\n9051\n9058\n9065\n9135\n9156\n9205\n9254\n9275\n9345\n9352\n9359\n9415\n9450\n9457\n9485\n9506\n9513\n9520\n9527\n9534\n9541\n9548\n9555\n9562\n9569\n9576\n9583\n9590\n9597\n9625\n9653\n9695\n9751\n9758\n9765\n9835\n9856\n9905\n9954\n9975\n" }
    ]
  },
  "mock4:8": {
    title: "数组倒序",
    note: "读入 10 个整数存入数组，从下标 9 到 0 倒序输出，一行一个。",
    solution: "#include <stdio.h>\nint main(void){\n    int a[10],i;\n    for(i=0;i<10;i++) if(scanf(\"%d\",&a[i])!=1) return 1;\n    for(i=9;i>=0;i--) printf(\"%d\\n\",a[i]);\n    return 0;\n}\n",
    tests: [
      { input: "70\n5\n14\n20\n19\n2\n99\n67\n13\n66\n", expected: "66\n13\n67\n99\n2\n19\n20\n14\n5\n70\n" },
      { input: "1\n2\n3\n4\n5\n6\n7\n8\n9\n10\n", expected: "10\n9\n8\n7\n6\n5\n4\n3\n2\n1\n" }
    ]
  },
  "mock4:10": {
    title: "调整数字",
    note: "按官方样例：先输出所有负数(保序)，再输出 0，最后输出所有正数(保序)，空格分隔。",
    solution: "#include <stdio.h>\nint main(void){\n    int n,a[20],i,first=1;\n    if(scanf(\"%d\",&n)!=1) return 1;\n    for(i=0;i<n;i++) scanf(\"%d\",&a[i]);\n    for(i=0;i<n;i++){\n        if(a[i]<0){ if(!first) putchar(' '); printf(\"%d\",a[i]); first=0; }\n    }\n    for(i=0;i<n;i++){\n        if(a[i]==0){ if(!first) putchar(' '); printf(\"%d\",a[i]); first=0; }\n    }\n    for(i=0;i<n;i++){\n        if(a[i]>0){ if(!first) putchar(' '); printf(\"%d\",a[i]); first=0; }\n    }\n    putchar('\\n');\n    return 0;\n}\n",
    tests: [
      { input: "7\n1 0 5 -2 0 -3 3\n", expected: "-2 -3 0 0 1 5 3\n" }
    ]
  },
  "mock5:6": {
    title: "字母统计",
    note: "读三行字符串，逐字符统计大写字母(A~Z)个数。",
    solution: "#include <stdio.h>\nint main(void){\n    char s[100]; int i,line,cnt=0;\n    for(line=0;line<3;line++){\n        if(!fgets(s,sizeof(s),stdin)) break;\n        for(i=0;s[i];i++) if(s[i]>='A'&&s[i]<='Z') cnt++;\n    }\n    printf(\"%d\\n\",cnt);\n    return 0;\n}\n",
    tests: [
      { input: "A-1 123\nABC abc\nG\n", expected: "5\n" },
      { input: "abc\ndef\nghi\n", expected: "0\n" },
      { input: "HELLO\nWorld\n123\n", expected: "6\n" }
    ]
  },
  "mock5:7": {
    title: "ASCII码值之和的差",
    note: "读两行字符串，分别累加各行字符的 ASCII 码值，输出两者之差(第一行减第二行)。",
    solution: "#include <stdio.h>\nint sumline(char *s){\n    int t=0,i;\n    for(i=0;s[i]&&s[i]!='\\n'&&s[i]!='\\r';i++) t+=s[i];\n    return t;\n}\nint main(void){\n    char s1[100],s2[100];\n    if(!fgets(s1,sizeof(s1),stdin)) return 1;\n    if(!fgets(s2,sizeof(s2),stdin)) return 1;\n    printf(\"%d\\n\", sumline(s1)-sumline(s2));\n    return 0;\n}\n",
    tests: [
      { input: "234\n123\n", expected: "3\n" },
      { input: "abc\nABC\n", expected: "96\n" },
      { input: "a\na\n", expected: "0\n" }
    ]
  },
  "mock5:8": {
    title: "大于平均分",
    note: "读 10 个整数，求平均值后统计比平均值大的数的个数。",
    solution: "#include <stdio.h>\nint main(void){\n    int a[10],i,cnt=0; double sum=0,avg;\n    for(i=0;i<10;i++){ if(scanf(\"%d\",&a[i])!=1) return 1; sum+=a[i]; }\n    avg=sum/10;\n    for(i=0;i<10;i++) if(a[i]>avg) cnt++;\n    printf(\"%d\\n\",cnt);\n    return 0;\n}\n",
    tests: [
      { input: "0 1 2 3 4 5 6 7 8 9\n", expected: "5\n" },
      { input: "5 5 5 5 5 5 5 5 5 5\n", expected: "0\n" },
      { input: "1 1 1 1 1 1 1 1 1 100\n", expected: "1\n" }
    ]
  },
  "mock5:9": {
    title: "输出不同的数",
    note: "读 10 个整数，按首次出现顺序输出不重复的数，一行一个。",
    solution: "#include <stdio.h>\nint main(void){\n    int a[10],i,j,dup;\n    for(i=0;i<10;i++) if(scanf(\"%d\",&a[i])!=1) return 1;\n    for(i=0;i<10;i++){\n        dup=0;\n        for(j=0;j<i;j++) if(a[j]==a[i]){dup=1;break;}\n        if(!dup) printf(\"%d\\n\",a[i]);\n    }\n    return 0;\n}\n",
    tests: [
      { input: "1 2 1 3 3 2 4 5 5 9\n", expected: "1\n2\n3\n4\n5\n9\n" },
      { input: "7 7 7 7 7 7 7 7 7 7\n", expected: "7\n" },
      { input: "9 8 7 6 5 4 3 2 1 0\n", expected: "9\n8\n7\n6\n5\n4\n3\n2\n1\n0\n" }
    ]
  },
  "mock5:10": {
    title: "回文串",
    note: "读入一行字符串(<=80)，去掉末尾换行后双指针比较首尾字符，回文输出 Y 否则 N。",
    solution: "#include <stdio.h>\n#include <string.h>\nint main(void){\n    char s[100]; int i,n,ok=1;\n    if(!fgets(s,sizeof(s),stdin)) return 1;\n    n=(int)strlen(s);\n    while(n>0 && (s[n-1]=='\\n'||s[n-1]=='\\r')) s[--n]='\\0';\n    for(i=0;i<n/2;i++) if(s[i]!=s[n-1-i]){ok=0;break;}\n    printf(\"%c\\n\", ok?'Y':'N');\n    return 0;\n}\n",
    tests: [
      { input: "abba\n", expected: "Y\n" },
      { input: "abcba\n", expected: "Y\n" },
      { input: "abc\n", expected: "N\n" },
      { input: "a\n", expected: "Y\n" }
    ]
  },
  "mock5:11": {
    title: "破密",
    note: "首字符明文=密文；从第二个起 明文 = ((密文-32)-(上一密文-32)+96)%96+32。读到 EOF 结束。",
    solution: "#include <stdio.h>\nint main(void){\n    int c, prev, first=1;\n    while((c=getchar())!=EOF){\n        if(c=='\\n'||c=='\\r'){ putchar(c); continue; }\n        if(first){ prev=c; putchar(c); first=0; }\n        else{\n            int p = ((c-32)-(prev-32)+96)%96 + 32;\n            putchar(p);\n            prev=c;\n        }\n    }\n    return 0;\n}\n",
    tests: [
      { input: "W<(tXG5z&m\\K/\n", expected: "Welldone,good\n" }
    ]
  },
  "mock5:12": {
    title: "求函数值",
    note: "按题给分段递归：x<3 返回 x；否则按 x%3 分别递归 F(x/3)*2、F((x-1)/3)+1、F((x-2)/3)+2。",
    solution: "#include <stdio.h>\nint F(int x){\n    if(x<3) return x;\n    if(x%3==0) return F(x/3)*2;\n    if(x%3==1) return F((x-1)/3)+1;\n    return F((x-2)/3)+2;\n}\nint main(void){\n    int x;\n    if(scanf(\"%d\",&x)!=1) return 1;\n    printf(\"%d\\n\", F(x));\n    return 0;\n}\n",
    tests: [
      { input: "20\n", expected: "6\n" },
      { input: "0\n", expected: "0\n" },
      { input: "2\n", expected: "2\n" },
      { input: "3\n", expected: "2\n" },
      { input: "10\n", expected: "3\n" },
      { input: "100\n", expected: "9\n" }
    ]
  },
  "mock5:13": {
    title: "找出3个数中最大的数",
    note: "读三个整数，输出最大值。",
    solution: "#include <stdio.h>\nint main(void){\n    int a,b,c,m;\n    if(scanf(\"%d%d%d\",&a,&b,&c)!=3) return 1;\n    m = a>b?a:b;\n    m = m>c?m:c;\n    printf(\"%d\\n\",m);\n    return 0;\n}\n",
    tests: [
      { input: "3 6 4\n", expected: "6\n" },
      { input: "-1 -2 -3\n", expected: "-1\n" },
      { input: "5 5 5\n", expected: "5\n" },
      { input: "10 20 7\n", expected: "20\n" }
    ]
  }
};

/* 三套考前模拟卷：复用已有判题数据的题 */
OJ_DATA["mock3:4"] = OJ_DATA["mock1:3"];
OJ_DATA["mock3:5"] = OJ_DATA["mock1:1"];
OJ_DATA["mock3:6"] = OJ_DATA["mock2:1"];
OJ_DATA["mock3:9"] = OJ_DATA["mock2:4"];
OJ_DATA["mock3:10"] = OJ_DATA["mock1:5"];
OJ_DATA["mock3:11"] = OJ_DATA["mock1:4"];
OJ_DATA["mock3:14"] = OJ_DATA["mock2:10"];
OJ_DATA["mock3:15"] = OJ_DATA["mock1:11"];
OJ_DATA["mock3:16"] = OJ_DATA["mock1:2"];
OJ_DATA["mock3:17"] = OJ_DATA["mock1:6"];
OJ_DATA["mock4:1"] = OJ_DATA["mock1:7"];
OJ_DATA["mock4:3"] = OJ_DATA["mock1:11"];
OJ_DATA["mock4:4"] = OJ_DATA["mock2:8"];
OJ_DATA["mock4:5"] = OJ_DATA["mock1:12"];
OJ_DATA["mock4:9"] = OJ_DATA["mock2:12"];
OJ_DATA["mock4:11"] = OJ_DATA["mock1:10"];
OJ_DATA["mock4:12"] = OJ_DATA["mock1:8"];
OJ_DATA["mock4:13"] = OJ_DATA["mock2:9"];
OJ_DATA["mock5:1"] = OJ_DATA["mock2:7"];
OJ_DATA["mock5:2"] = OJ_DATA["mock2:5"];
OJ_DATA["mock5:3"] = OJ_DATA["mock1:6"];
OJ_DATA["mock5:4"] = OJ_DATA["mock1:12"];
OJ_DATA["mock5:5"] = OJ_DATA["mock2:4"];

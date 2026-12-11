/* 第 4 章附录：不定积分 16 题逐题精解（35–50）
   注意：HTML 里的数学片段中，小于号一律写成 &lt;，否则会被浏览器当成标签起头。*/
window.EXERCISES = window.EXERCISES || {};

window.EXERCISES['jf16'] = {
  crumb: '不定积分 · 16 题精解',
  overline: '第 4 章 · 不定积分 · 习题 35–50',
  title: '十六道积分，六套工具',
  tagline: '先认型，再挑工具，最后求导验算。题目按方法归类，不按题号。',
  meta: ['16 题', '6 类方法', '约 45 分钟', '全部含解析'],

  intro: String.raw`
<p class="lead">这 16 题（35–50）几乎覆盖了经管类不定积分的全部常规套路。难点往往不在算，而在<strong>第一眼怎么判断</strong>：换什么、拆什么、先除还是先配方。</p>
<p>每道题都按同一个顺序写：认型 → 步骤 → 答案 → 留意。看的时候先遮住步骤，自己在纸上写两步，卡住的那一步才是真正没懂的地方。</p>

<div class="callout callout-tip"><span class="tag">三问</span>
<p>① <strong>有没有根号？</strong> \(\sqrt{a^{2}-x^{2}}\) 令 \(x=a\sin t\)，\(\sqrt{x^{2}-a^{2}}\) 令 \(x=a\sec t\)，\(\sqrt{x^{2}+a^{2}}\) 令 \(x=a\tan t\)。<br>
② <strong>分母能不能分解？</strong> 能分解就走部分分式；不能分解就配方，凑 \(\arctan\) 或 \(\ln\)。<br>
③ <strong>分子是不是分母的导数（或差一个常数）？</strong> 是就直接凑微分，一步出结果。</p></div>
`,

  methods: [
    { key: 'tri', name: '三角代换', hint: '根号挡路时换掉它，回代别忘' },
    { key: 'formula', name: '公式 · 配方', hint: '平方差套 ln，二次三项式先配方' },
    { key: 'partial', name: '有理函数', hint: '真分式拆部分分式，假分式先做除法' },
    { key: 'diff', name: '凑微分 · 拆项', hint: '分子凑分母导数，或把 1 写成差' },
    { key: 'rat', name: '有理化', hint: '分母乘共轭，塌成常数再拆' },
    { key: 'ident', name: '恒等变形', hint: '假分式先拆 1，再同除 cos²x' }
  ],

  items: [
    {
      no: '35',
      type: 'tri',
      typeName: '三角代换',
      tex: String.raw`\int\frac{x^{2}}{\sqrt{1-x^{2}}}\,\mathrm{d}x`,
      idea: String.raw`根号是 \(\sqrt{1-x^{2}}\) 的标准形，令 \(x=\sin t\)，根号和 \(\mathrm{d}x\) 会同时变成 \(\cos t\)。`,
      steps: [
        String.raw`<p>令 \(x=\sin t\ \left(-\frac{\pi}{2}&lt;t&lt;\frac{\pi}{2}\right)\)，则 \(\mathrm{d}x=\cos t\,\mathrm{d}t\)，\(\sqrt{1-x^{2}}=\cos t\)：</p>\[
\int\frac{x^{2}}{\sqrt{1-x^{2}}}\,\mathrm{d}x=\int\frac{\sin^{2}t}{\cos t}\cdot\cos t\,\mathrm{d}t=\int\sin^{2}t\,\mathrm{d}t
\]`,
        String.raw`<p>用降次公式 \(\sin^{2}t=\frac{1-\cos2t}{2}\)：</p>\[
\int\sin^{2}t\,\mathrm{d}t=\int\frac{1-\cos2t}{2}\,\mathrm{d}t=\frac{t}{2}-\frac{\sin2t}{4}+C
\]`,
        String.raw`<p>回代：\(t=\arcsin x\)，\(\sin2t=2\sin t\cos t=2x\sqrt{1-x^{2}}\)，所以</p>\[
\frac{\arcsin x}{2}-\frac{x\sqrt{1-x^{2}}}{2}+C
\]`
      ],
      ans: String.raw`\frac{1}{2}\arcsin x-\frac{1}{2}x\sqrt{1-x^{2}}+C`,
      note: String.raw`另一条路更快：把 \(x^{2}\) 写成 \(1-(1-x^{2})\)，拆成 \(\int\frac{\mathrm{d}x}{\sqrt{1-x^{2}}}-\int\sqrt{1-x^{2}}\,\mathrm{d}x\)，结果相同。回代时最常错的是把 \(\sin2t\) 直接写成 \(2t\)。`
    },

    {
      no: '36',
      type: 'formula',
      typeName: '倒代换',
      tex: String.raw`\int\frac{\mathrm{d}x}{x\sqrt{x^{2}-1}}\quad(x&gt;1)`,
      idea: String.raw`根号外面还挂着一个 \(x\)，这正是「倒代换」的信号：令 \(x=\frac1t\)，\(x\) 和 \(\mathrm{d}x\) 一起被换掉。`,
      steps: [
        String.raw`<p>令 \(x=\frac{1}{t}\)（\(x&gt;1\) 时 \(0&lt;t&lt;1\)），则 \(\mathrm{d}x=-\frac{\mathrm{d}t}{t^{2}}\)，\(\sqrt{x^{2}-1}=\frac{\sqrt{1-t^{2}}}{t}\)：</p>\[
\int\frac{\mathrm{d}x}{x\sqrt{x^{2}-1}}=\int\frac{-\mathrm{d}t/t^{2}}{\frac1t\cdot\frac{\sqrt{1-t^{2}}}{t}}=-\int\frac{\mathrm{d}t}{\sqrt{1-t^{2}}}
\]`,
        String.raw`<p>这是一个基本积分：</p>\[
-\int\frac{\mathrm{d}t}{\sqrt{1-t^{2}}}=-\arcsin t+C
\]`,
        String.raw`<p>回代 \(t=\frac1x\)，再用 \(\arccos\frac1x=\frac{\pi}{2}-\arcsin\frac1x\) 把常数吸收掉：</p>\[
-\arcsin\frac1x+C=\arccos\frac1x+C
\]`
      ],
      ans: String.raw`\arccos\frac{1}{x}+C\quad\left(=\operatorname{arcsec}|x|+C\right)`,
      note: String.raw`\(x&lt;-1\) 时 \(\arccos\frac1x\) 的导数会差一个符号，统一写法是 \(\operatorname{arcsec}|x|+C\)；经管类题目一般只考 \(x&gt;1\)。也可直接查表 \(\int\frac{\mathrm{d}u}{u\sqrt{u^{2}-a^{2}}}=\frac1a\operatorname{arcsec}\left|\frac ua\right|+C\)。`
    },

    {
      no: '37',
      type: 'tri',
      typeName: '三角代换',
      tex: String.raw`\int\frac{\sqrt{x^{2}-16}}{x}\,\mathrm{d}x\quad(x&gt;4)`,
      idea: String.raw`根号是 \(\sqrt{x^{2}-a^{2}}\) 型，令 \(x=4\sec t\)；\(\sec t\) 恰好和分母的 \(x\) 约掉。`,
      steps: [
        String.raw`<p>令 \(x=4\sec t\ \left(0&lt;t&lt;\frac{\pi}{2}\right)\)，则 \(\mathrm{d}x=4\sec t\tan t\,\mathrm{d}t\)，\(\sqrt{x^{2}-16}=4\tan t\)：</p>\[
\int\frac{\sqrt{x^{2}-16}}{x}\,\mathrm{d}x=\int\frac{4\tan t}{4\sec t}\cdot4\sec t\tan t\,\mathrm{d}t=4\int\tan^{2}t\,\mathrm{d}t
\]`,
        String.raw`<p>\(\tan^{2}t=\sec^{2}t-1\)，逐项积：</p>\[
4\int\left(\sec^{2}t-1\right)\mathrm{d}t=4\left(\tan t-t\right)+C
\]`,
        String.raw`<p>回代：\(\tan t=\frac{\sqrt{x^{2}-16}}{4}\)，\(t=\arccos\frac4x\)：</p>\[
\sqrt{x^{2}-16}-4\arccos\frac4x+C
\]`
      ],
      ans: String.raw`\sqrt{x^{2}-16}-4\arccos\frac{4}{x}+C`,
      note: String.raw`第二法：令 \(u=\sqrt{x^{2}-16}\)，则 \(x^{2}=u^{2}+16\)，\(x\,\mathrm{d}x=u\,\mathrm{d}u\)，原式变成 \(\int\frac{u^{2}}{u^{2}+16}\mathrm{d}u=u-4\arctan\frac u4+C\)。两种形式完全相等，因为 \(\arccos\frac4x=\arctan\frac{\sqrt{x^{2}-16}}{4}\)。`
    },

    {
      no: '38',
      type: 'formula',
      typeName: '公式 · 配方',
      tex: String.raw`\int\frac{\mathrm{d}x}{2x^{2}-1}`,
      idea: String.raw`分母是「平方差」\(\left(\sqrt2 x\right)^{2}-1^{2}\)，套 \(\int\frac{\mathrm{d}u}{u^{2}-a^{2}}\) 的对数公式。`,
      steps: [
        String.raw`<p>先换掉系数：令 \(u=\sqrt2 x\)，\(\mathrm{d}u=\sqrt2\,\mathrm{d}x\)：</p>\[
\int\frac{\mathrm{d}x}{2x^{2}-1}=\frac{1}{\sqrt2}\int\frac{\mathrm{d}u}{u^{2}-1}
\]`,
        String.raw`<p>用 \(\int\frac{\mathrm{d}u}{u^{2}-a^{2}}=\frac{1}{2a}\ln\left|\frac{u-a}{u+a}\right|+C\)，取 \(a=1\)：</p>\[
\frac{1}{\sqrt2}\cdot\frac12\ln\left|\frac{u-1}{u+1}\right|+C=\frac{\sqrt2}{4}\ln\left|\frac{\sqrt2 x-1}{\sqrt2 x+1}\right|+C
\]`
      ],
      ans: String.raw`\frac{\sqrt2}{4}\ln\left|\frac{\sqrt2 x-1}{\sqrt2 x+1}\right|+C`,
      note: String.raw`最容易漏的是 \(u=\sqrt2x\) 带出来的 \(\frac{1}{\sqrt2}\)。若把分母写成 \(2\left(x^{2}-\frac12\right)\)、取 \(a=\frac{1}{\sqrt2}\)，结果一样。`
    },

    {
      no: '39',
      type: 'formula',
      typeName: '公式 · 配方',
      tex: String.raw`\int\frac{\mathrm{d}x}{4x^{2}+4x+5}`,
      idea: String.raw`二次三项式不能分解，那就配方成 \(u^{2}+a^{2}\)，直接出 \(\arctan\)。`,
      steps: [
        String.raw`<p>配方：\(4x^{2}+4x+5=(2x+1)^{2}+4\)。令 \(u=2x+1\)，\(\mathrm{d}u=2\,\mathrm{d}x\)：</p>\[
\int\frac{\mathrm{d}x}{(2x+1)^{2}+4}=\frac12\int\frac{\mathrm{d}u}{u^{2}+2^{2}}
\]`,
        String.raw`<p>套 \(\int\frac{\mathrm{d}u}{u^{2}+a^{2}}=\frac1a\arctan\frac ua+C\)，\(a=2\)：</p>\[
\frac12\cdot\frac12\arctan\frac u2+C=\frac14\arctan\frac{2x+1}{2}+C
\]`
      ],
      ans: String.raw`\frac14\arctan\frac{2x+1}{2}+C`,
      note: String.raw`分母常数是 \(2^{2}=4\)，所以里面是 \(\arctan\frac u2\) 而不是 \(\arctan u\)；\(u=2x+1\) 又带来一个 \(\frac12\)，两个 \(\frac12\) 叠成 \(\frac14\)。`
    },

    {
      no: '40',
      type: 'diff',
      typeName: '凑微分',
      tex: String.raw`\int\frac{x+1}{x^{2}+2x+17}\,\mathrm{d}x`,
      idea: String.raw`分子的 \(x+1\) 恰好是分母导数 \(2x+2\) 的一半——这题不需要技巧，直接凑微分。`,
      steps: [
        String.raw`<p>因为 \(\left(x^{2}+2x+17\right)^{\prime}=2x+2=2(x+1)\)，所以 \((x+1)\mathrm{d}x=\frac12\,\mathrm{d}\left(x^{2}+2x+17\right)\)：</p>\[
\int\frac{x+1}{x^{2}+2x+17}\,\mathrm{d}x=\frac12\int\frac{\mathrm{d}\left(x^{2}+2x+17\right)}{x^{2}+2x+17}
\]`,
        String.raw`<p>直接得对数：</p>\[
\frac12\ln\left(x^{2}+2x+17\right)+C
\]`
      ],
      ans: String.raw`\frac12\ln\left(x^{2}+2x+17\right)+C`,
      note: String.raw`分母 \(=(x+1)^{2}+16&gt;0\)，绝对值可省。若分子换成 \(x+5\) 这类不成比例的，先拆成 \(\frac12(2x+2)+4\)，再分成两项。`
    },

    {
      no: '41',
      type: 'partial',
      typeName: '有理函数',
      tex: String.raw`\int\frac{\mathrm{d}x}{x^{2}-3x-4}`,
      idea: String.raw`分母能分解成 \((x-4)(x+1)\)，拆成两个一次分式。`,
      steps: [
        String.raw`<p>设 \(\frac{1}{(x-4)(x+1)}=\frac{A}{x-4}+\frac{B}{x+1}\)，通分得 \(A(x+1)+B(x-4)=1\)。</p>`,
        String.raw`<p>代特殊值最快：令 \(x=4\)，\(5A=1\)，\(A=\frac15\)；令 \(x=-1\)，\(-5B=1\)，\(B=-\frac15\)。</p>`,
        String.raw`<p>逐项积分：</p>\[
\frac15\ln|x-4|-\frac15\ln|x+1|+C=\frac15\ln\left|\frac{x-4}{x+1}\right|+C
\]`
      ],
      ans: String.raw`\frac15\ln\left|\frac{x-4}{x+1}\right|+C`,
      note: String.raw`分子是常数时，「代根」比解方程组快得多。绝对值不能丢，因为 \(x-4\)、\(x+1\) 都会变号。`
    },

    {
      no: '42',
      type: 'partial',
      typeName: '有理函数',
      tex: String.raw`\int\frac{x-1}{x^{2}+5x+6}\,\mathrm{d}x`,
      idea: String.raw`分母分解成 \((x+2)(x+3)\)，分子是一次的，仍走部分分式。`,
      steps: [
        String.raw`<p>设 \(\frac{x-1}{(x+2)(x+3)}=\frac{A}{x+2}+\frac{B}{x+3}\)，得 \(A(x+3)+B(x+2)=x-1\)。</p>`,
        String.raw`<p>令 \(x=-2\)：\(A=-3\)；令 \(x=-3\)：\(-B=-4\)，\(B=4\)。</p>\[
\frac{x-1}{(x+2)(x+3)}=\frac{-3}{x+2}+\frac{4}{x+3}
\]`,
        String.raw`<p>积分：</p>\[
-3\ln|x+2|+4\ln|x+3|+C
\]`
      ],
      ans: String.raw`4\ln|x+3|-3\ln|x+2|+C`,
      note: String.raw`\(x=-2\) 对应的是 \(\ln|x+2|\) 的系数，别和 \(x=-3\) 那项写反。分子次数低于分母，不用先做除法。`
    },

    {
      no: '43',
      type: 'partial',
      typeName: '有理函数',
      tex: String.raw`\int\frac{x^{3}}{x^{2}+4}\,\mathrm{d}x`,
      idea: String.raw`分子 3 次、分母 2 次，是假分式，先做除法把它变成「多项式 + 真分式」。`,
      steps: [
        String.raw`<p>做除法：\(x^{3}=x\left(x^{2}+4\right)-4x\)，所以</p>\[
\frac{x^{3}}{x^{2}+4}=x-\frac{4x}{x^{2}+4}
\]`,
        String.raw`<p>两项都能直接积：\(\int x\,\mathrm{d}x=\frac{x^{2}}{2}\)，而</p>\[
\int\frac{4x}{x^{2}+4}\,\mathrm{d}x=2\int\frac{\mathrm{d}\left(x^{2}+4\right)}{x^{2}+4}=2\ln\left(x^{2}+4\right)
\]`
      ],
      ans: String.raw`\frac{x^{2}}{2}-2\ln\left(x^{2}+4\right)+C`,
      note: String.raw`分子次数 ≥ 分母次数时，必须先除；除完剩下的部分往往正好是「分子 = 分母导数的一半」型。\(x^{2}+4&gt;0\)，对数里不必加绝对值。`
    },

    {
      no: '44',
      type: 'partial',
      typeName: '有理函数',
      tex: String.raw`\int\frac{x\,\mathrm{d}x}{(4-5x)^{2}}`,
      idea: String.raw`分母是一次式的平方，令 \(u=4-5x\)，顺便把分子上的 \(x\) 也写成 \(u\) 的式子。`,
      steps: [
        String.raw`<p>令 \(u=4-5x\)，则 \(x=\frac{4-u}{5}\)，\(\mathrm{d}x=-\frac{\mathrm{d}u}{5}\)：</p>\[
\int\frac{x\,\mathrm{d}x}{(4-5x)^{2}}=\int\frac{\frac{4-u}{5}}{u^{2}}\left(-\frac{\mathrm{d}u}{5}\right)=-\frac{1}{25}\int\left(\frac{4}{u^{2}}-\frac{1}{u}\right)\mathrm{d}u
\]`,
        String.raw`<p>逐项积（\(\int u^{-2}\mathrm{d}u=-u^{-1}\)）：</p>\[
-\frac{1}{25}\left(-\frac{4}{u}-\ln|u|\right)+C=\frac{4}{25u}+\frac{1}{25}\ln|u|+C
\]`,
        String.raw`<p>回代 \(u=4-5x\)：</p>\[
\frac{4}{25(4-5x)}+\frac{1}{25}\ln|4-5x|+C
\]`
      ],
      ans: String.raw`\frac{4}{25(4-5x)}+\frac{1}{25}\ln|4-5x|+C`,
      note: String.raw`换元时 \(x\) 必须一起换掉，不能把 \(x\) 留在式子里。\(\int\frac{\mathrm{d}u}{u^{2}}=-\frac1u\) 的负号最容易丢，建议求导验算一次。`
    },

    {
      no: '45',
      type: 'diff',
      typeName: '凑微分',
      tex: String.raw`\int\frac{x+(\arctan x)^{2}}{x^{2}+1}\,\mathrm{d}x`,
      idea: String.raw`分母 \(1+x^{2}\) 的导数正是分子里的 \(x\)，而 \(\frac{\mathrm{d}x}{1+x^{2}}=\mathrm{d}(\arctan x)\)，两项各配一个微分。`,
      steps: [
        String.raw`<p>拆成两项：</p>\[
\int\frac{x}{x^{2}+1}\,\mathrm{d}x+\int\frac{(\arctan x)^{2}}{x^{2}+1}\,\mathrm{d}x
\]`,
        String.raw`<p>第一项凑 \(\mathrm{d}(x^{2}+1)\)，得 \(\frac12\ln(1+x^{2})\)；第二项令 \(u=\arctan x\)：</p>\[
\int u^{2}\,\mathrm{d}u=\frac{u^{3}}{3}=\frac{(\arctan x)^{3}}{3}
\]`
      ],
      ans: String.raw`\frac12\ln\left(1+x^{2}\right)+\frac13\left(\arctan x\right)^{3}+C`,
      note: String.raw`看到 \(\frac{\text{某式}}{1+x^{2}}\) 就先想 \(\arctan x\)。和式一定先拆开再凑，不要试图整体换元。`
    },

    {
      no: '46',
      type: 'diff',
      typeName: '拆项',
      tex: String.raw`\int\frac{\mathrm{d}x}{x\left(x^{6}+4\right)}`,
      idea: String.raw`分母是 \(x\) 乘 \((x^{6}+4)\)，直接换元都不顺；把分子 1 写成「一堆之差」，拆成两个好积的项。`,
      steps: [
        String.raw`<p>关键的一步：把 1 写成 \(\frac{(x^{6}+4)-x^{6}}{4}\)：</p>\[
\frac{1}{x\left(x^{6}+4\right)}=\frac{1}{4}\cdot\frac{\left(x^{6}+4\right)-x^{6}}{x\left(x^{6}+4\right)}=\frac14\left(\frac1x-\frac{x^{5}}{x^{6}+4}\right)
\]`,
        String.raw`<p>两项分别积：\(\int\frac{\mathrm{d}x}{x}=\ln|x|\)；\(\int\frac{x^{5}}{x^{6}+4}\mathrm{d}x=\frac16\int\frac{\mathrm{d}\left(x^{6}+4\right)}{x^{6}+4}=\frac16\ln\left(x^{6}+4\right)\)。</p>\[
\frac14\ln|x|-\frac{1}{24}\ln\left(x^{6}+4\right)+C
\]`
      ],
      ans: String.raw`\frac14\ln|x|-\frac{1}{24}\ln\left(x^{6}+4\right)+C`,
      note: String.raw`验算：\(\frac{1}{4x}-\frac{x^{5}}{4(x^{6}+4)}=\frac{(x^{6}+4)-x^{6}}{4x(x^{6}+4)}=\frac{1}{x(x^{6}+4)}\)。令 \(t=x^{6}\) 反而会卡在剩下的 \(x^{5}\) 上，别绕远路。`
    },

    {
      no: '47',
      type: 'rat',
      typeName: '有理化',
      tex: String.raw`\int\frac{x}{x-\sqrt{x^{2}-1}}\,\mathrm{d}x`,
      idea: String.raw`分母是 \(x-\sqrt{x^{2}-1}\)，乘共轭 \(x+\sqrt{x^{2}-1}\) 后分母等于 \(x^{2}-(x^{2}-1)=1\)，整个分式塌成多项式。`,
      steps: [
        String.raw`<p>分子分母同乘 \(x+\sqrt{x^{2}-1}\)：</p>\[
\int\frac{x\left(x+\sqrt{x^{2}-1}\right)}{x^{2}-\left(x^{2}-1\right)}\,\mathrm{d}x=\int x^{2}\,\mathrm{d}x+\int x\sqrt{x^{2}-1}\,\mathrm{d}x
\]`,
        String.raw`<p>第二项凑 \(\mathrm{d}(x^{2}-1)\)：</p>\[
\frac12\int\left(x^{2}-1\right)^{1/2}\mathrm{d}\left(x^{2}-1\right)=\frac13\left(x^{2}-1\right)^{3/2}
\]`
      ],
      ans: String.raw`\frac{x^{3}}{3}+\frac13\left(x^{2}-1\right)^{3/2}+C`,
      note: String.raw`有理化的意义就在于把「根式分母」变成常数 1。若分母是 \(\sqrt{x+a}-\sqrt{x+b}\)，乘共轭后剩下 \(a-b\)，同样是常数。`
    },

    {
      no: '48',
      type: 'rat',
      typeName: '有理化',
      tex: String.raw`\int\sqrt{\frac{a+x}{a-x}}\,\mathrm{d}x\quad(a\ne0)`,
      idea: String.raw`根号里是分式，先通分：\(\frac{a+x}{a-x}=\frac{(a+x)^{2}}{a^{2}-x^{2}}\)，根号就能拆成「分子除以 \(\sqrt{a^{2}-x^{2}}\)」。`,
      steps: [
        String.raw`<p>设 \(a&gt;0\)，\(-a&lt;x&lt;a\)。通分再开根：</p>\[
\sqrt{\frac{a+x}{a-x}}=\sqrt{\frac{(a+x)^{2}}{a^{2}-x^{2}}}=\frac{a+x}{\sqrt{a^{2}-x^{2}}}
\]`,
        String.raw`<p>拆成两项，都是基本积分：</p>\[
a\int\frac{\mathrm{d}x}{\sqrt{a^{2}-x^{2}}}+\int\frac{x\,\mathrm{d}x}{\sqrt{a^{2}-x^{2}}}=a\arcsin\frac xa-\sqrt{a^{2}-x^{2}}+C
\]`
      ],
      ans: String.raw`a\arcsin\frac{x}{a}-\sqrt{a^{2}-x^{2}}+C\quad(a&gt;0)`,
      note: String.raw`第二项：\(\int\frac{x\,\mathrm{d}x}{\sqrt{a^{2}-x^{2}}}=-\frac12\int\left(a^{2}-x^{2}\right)^{-1/2}\mathrm{d}\left(a^{2}-x^{2}\right)=-\sqrt{a^{2}-x^{2}}\)。若 \(a&lt;0\)，不能直接套公式，先令 \(t=-x\) 把系数化为正再回代。`
    },

    {
      no: '49',
      type: 'tri',
      typeName: '三角代换',
      tex: String.raw`\int\frac{\mathrm{d}x}{x^{2}\sqrt{1-x^{2}}}`,
      idea: String.raw`根号是 \(\sqrt{1-x^{2}}\)，外面的 \(x^{2}\) 在换成 \(\sin t\) 后正好和 \(\mathrm{d}x\) 的 \(\cos t\) 约掉，只剩 \(\csc^{2}t\)。`,
      steps: [
        String.raw`<p>令 \(x=\sin t\ \left(0&lt;|t|&lt;\frac{\pi}{2}\right)\)，\(\mathrm{d}x=\cos t\,\mathrm{d}t\)，\(\sqrt{1-x^{2}}=\cos t\)：</p>\[
\int\frac{\mathrm{d}x}{x^{2}\sqrt{1-x^{2}}}=\int\frac{\cos t\,\mathrm{d}t}{\sin^{2}t\cos t}=\int\csc^{2}t\,\mathrm{d}t
\]`,
        String.raw`<p>\(\int\csc^{2}t\,\mathrm{d}t=-\cot t\)，回代 \(\cot t=\frac{\cos t}{\sin t}=\frac{\sqrt{1-x^{2}}}{x}\)：</p>\[
-\frac{\sqrt{1-x^{2}}}{x}+C
\]`
      ],
      ans: String.raw`-\frac{\sqrt{1-x^{2}}}{x}+C`,
      note: String.raw`换元后 \(\cos t\) 直接约掉，只剩 \(\csc^{2}t\)，这就是本题用 \(x=\sin t\) 而不是 \(x=\frac1t\) 的原因。\(x=0\) 不在定义域内。`
    },

    {
      no: '50',
      type: 'ident',
      typeName: '恒等变形',
      tex: String.raw`\int\frac{\sin^{2}x}{1+\sin^{2}x}\,\mathrm{d}x`,
      idea: String.raw`分子分母同为 \(\sin^{2}x\) 的一次式（假分式），先拆成 \(1-\frac{1}{1+\sin^{2}x}\)，再把后者的分子分母同除 \(\cos^{2}x\) 换成 \(\tan x\)。`,
      steps: [
        String.raw`<p>先拆：</p>\[
\frac{\sin^{2}x}{1+\sin^{2}x}=1-\frac{1}{1+\sin^{2}x},\qquad \text{原式}=x-I
\]`,
        String.raw`<p>对 \(I=\int\frac{\mathrm{d}x}{1+\sin^{2}x}\)，分子分母同除 \(\cos^{2}x\)，用 \(\sec^{2}x=1+\tan^{2}x\)：</p>\[
I=\int\frac{\sec^{2}x}{\sec^{2}x+\tan^{2}x}\,\mathrm{d}x=\int\frac{\mathrm{d}\left(\tan x\right)}{1+2\tan^{2}x}
\]`,
        String.raw`<p>令 \(u=\tan x\)，套 \(\int\frac{\mathrm{d}u}{1+2u^{2}}=\frac{1}{\sqrt2}\arctan\left(\sqrt2 u\right)\)：</p>\[
I=\frac{1}{\sqrt2}\arctan\left(\sqrt2\tan x\right)+C
\]`
      ],
      ans: String.raw`x-\frac{1}{\sqrt2}\arctan\left(\sqrt2\tan x\right)+C`,
      note: String.raw`\(\sec^{2}x+\tan^{2}x=1+2\tan^{2}x\)，别算成 \(1+\tan^{2}x\)。原函数在 \(x=\frac{\pi}{2}+k\pi\) 处断开，各连续区间上的常数可以不同。`
    }
  ]
};

/* 全局题库文件 - 由管理员维护并发布，普通用户只读 */
(function () {
  var off = function (h) { return new Date(Date.now() + h * 3600000).toISOString(); };
  var now = new Date().toISOString();
  window.QUESTION_BANK = {
    version: 1,
    exportedAt: now,
    questions: [
      {
        id: 'MATC_001', number: 0, code: 'MATC_001', subject: '数学竞赛', kind: 'text',
        title: '[示例] 基本不等式求最小值', source: '数学竞赛训练', difficulty: '提高', link: '',
        content: '设 $x>0$，求 $x+\\frac{1}{x}$ 的最小值。\n\n> 提示：考虑均值不等式 $a+b\\ge 2\\sqrt{ab}$。',
        solution: '由均值不等式：\n\n$$x+\\frac{1}{x}\\ge 2\\sqrt{x\\cdot \\frac{1}{x}}=2$$\n\n当且仅当 $x=1$ 时取等号，故最小值为 $2$。',
        tags: ['不等式', '均值不等式'], images: [], createdAt: now, updatedAt: now
      },
      {
        id: 'CSP_001', number: 0, code: 'CSP_001', subject: '信息竞赛', kind: 'info',
        title: '[示例] A+B Problem', source: '洛谷 P1000', difficulty: '入门',
        link: 'https://www.luogu.com.cn/problem/P1000', content: '',
        solution: '读入两个整数，输出它们的和。\n\n```cpp\n#include <bits/stdc++.h>\nusing namespace std;\nint main(){int a,b;cin>>a>>b;cout<<a+b;return 0;}\n```',
        tags: ['入门', '模拟'], images: [], createdAt: now, updatedAt: now
      },
      {
        id: 'PHY_09A_U1_001', number: 0, code: 'PHY_09A_U1_001', subject: '物理', kind: 'text',
        title: '[示例] 匀加速直线运动的位移', source: '物理九上 U1 作业', difficulty: '普及', link: '',
        content: '一辆汽车从静止开始，以加速度 $a=2\\,\\mathrm{m/s^2}$ 做匀加速直线运动，求 $t=3\\,\\mathrm{s}$ 时的位移。',
        solution: '由 $s=\\frac{1}{2}at^2$，代入得 $s=\\frac{1}{2}\\times 2\\times 3^2=9\\,\\mathrm{m}$。',
        tags: ['运动学'], images: [], createdAt: now, updatedAt: now
      }
    ],
    lists: [
      {
        id: 'list_100', code: '100', title: '[入门1] 顺序结构', category: '入门', type: '官方题单', author: '洛谷', favorites: 40212,
        description: '千里之行，始于足下。程序设计里花样繁多，但还是要从最简单的地方开始学习，由浅入深，直至掌握。\n\n建议按顺序完成，每道题都自己写一遍代码。',
        codes: ['MATC_001', 'CSP_001', 'PHY_09A_U1_001'], createdAt: now, updatedAt: now
      },
      {
        id: 'list_101', code: '101', title: '[算法1-1] 模拟与高精度', category: '算法', type: '官方题单', author: '洛谷', favorites: 8212,
        description: '把题目描述的每一步如实写出来，就是模拟。\n\n高精度则处理超出普通整数范围的运算。',
        codes: ['MATC_001', 'CSP_001', 'PHY_09A_U1_001'], createdAt: now, updatedAt: now
      },
      {
        id: 'list_102', code: '102', title: '英语阅读强化训练', category: '进阶', type: '我的题单', author: '我', favorites: 12,
        description: '按单元收集阅读题，配合结构化题号快速定位到作业与小题。',
        codes: ['MATC_001', 'CSP_001'], createdAt: now, updatedAt: now
      },
      {
        id: 'list_103', code: '103', title: '错题巩固', category: '进阶', type: '我的题单', author: '我', favorites: 3,
        description: '把尝试过但未通过的题目集中起来反复练。状态会在题目标记后自动同步。',
        codes: ['CSP_001'], createdAt: now, updatedAt: now
      }
    ],
    contests: [
      {
        id: 'contest_373991', code: '373991', title: '[LGR-323-Div.4] 洛谷入门赛 #54', category: '官方比赛', series: 'OI',
        organizer: '洛谷官方团队', rated: true, participants: 5780,
        startAt: off(-26), endAt: off(-24),
        description: '洛谷入门赛 #54 赛前公告\n\n本次比赛中，选手需要在规定时间内完成所有题目。\n\n- 比赛时间：2 小时\n- 题目数量：3 道\n- 计分：每题 100 分\n\n本地演示数据仅供体验界面与流程，成绩保存在本机。',
        problems: [
          { letter: 'A', code: 'MATC_001', score: 100 },
          { letter: 'B', code: 'CSP_001', score: 100 },
          { letter: 'C', code: 'PHY_09A_U1_001', score: 100 }
        ], createdAt: now
      },
      {
        id: 'contest_373992', code: '373992', title: '周末练习赛 · 基础场', category: '个人公开赛', series: 'OI',
        organizer: '我', rated: false, participants: 0,
        startAt: off(-1), endAt: off(2),
        description: '正在进行的本地练习赛。\n\n进入题目后界面会切换到比赛模式：隐藏难度与标签，只保留题面、题号导航和计分。',
        problems: [
          { letter: 'A', code: 'MATC_001', score: 100 },
          { letter: 'B', code: 'CSP_001', score: 100 }
        ], createdAt: now
      },
      {
        id: 'contest_373993', code: '373993', title: '2026 新生赛（重现赛）', category: '重现赛', series: 'ICPC',
        organizer: '本地题单', rated: true, participants: 128,
        startAt: off(24), endAt: off(27),
        description: '即将开始的重现赛，适合赛前热身。\n\n报名时间截止到比赛开始之前。',
        problems: [
          { letter: 'A', code: 'MATC_001', score: 100 },
          { letter: 'B', code: 'CSP_001', score: 100 },
          { letter: 'C', code: 'PHY_09A_U1_001', score: 100 }
        ], createdAt: now
      }
    ]
  };
})();

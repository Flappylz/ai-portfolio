export const apps = [
  {
    id: 'carrier',
    productTitle: '呼入客服 Agent',
    value: '把套餐、账单和故障咨询放进同一条可追踪的呼入流程。',
    result: '3 类咨询入口',
    type: 'INBOUND',
    avatar: { image: 'assets/avatars/carrier-lan.png', speakingImage: 'assets/avatars/carrier-lan-speaking.png', roleCode: 'LAN / 01', shortRole: '运营商客服', alt: '小岚，运营商语音客服原创角色', accent: 'cyan', signal: '套餐 · 账单 · 故障' },
    caseRoute: '#/projects/carrier',
    number: '01',
    title: '运营商呼入咨询',
    label: '运营商呼入',
    description: '模拟用户来电咨询套餐、账单和故障，展示意图识别、知识检索和转人工。',
    tags: ['呼入分流', '知识库', '转人工'],
    route: '#/apps/voice?scenario=carrier',
    accent: 'violet'
  },
  {
    id: 'football',
    productTitle: '足球人格语音测试',
    value: '用连续语音问答验证状态衔接、进度和结果解释。',
    result: '5 轮语音问答',
    type: 'OUTBOUND',
    avatar: { image: 'assets/avatars/football-leo.png', speakingImage: 'assets/avatars/football-leo-speaking.png', roleCode: 'LEO / 02', shortRole: '足球人格教练', alt: 'Leo，足球人格语音教练原创角色', accent: 'amber', signal: '五轮 · 维度 · 解释' },
    caseRoute: '#/projects/football',
    number: '02',
    title: '足球人格测试',
    label: '足球人格测试',
    description: '通过连续语音问答完成足球人格测试，展示题库、轮次状态和结果评估。',
    tags: ['多轮问答', '进度', '结果解释'],
    route: '#/apps/voice?scenario=football',
    accent: 'orange'
  },
  {
    id: 'companion',
    productTitle: '电子女友 · 小满',
    value: '桌面陪伴型实时语音数字人，把字幕、动作和事件轨迹放进一个可体验的 Web 舞台。',
    result: 'TIANGONG · VIDU S2 · LAB',
    type: 'COMPANION',
    avatar: { image: 'assets/avatars/companion-xiaoman.svg', speakingImage: 'assets/avatars/companion-xiaoman.svg', roleCode: 'XIAOMAN / 03', shortRole: '桌面数字人', alt: '小满，桌面陪伴型实时语音数字人', accent: 'rose', signal: '字幕 · 动作 · 轨迹' },
    caseRoute: '#/projects/companion',
    number: '03',
    title: '电子女友 · 小满',
    label: '桌面数字人',
    description: '数字人窗口、实时字幕、动作指令和通话事件轨迹的 Web 舞台。当前公开版默认走 Sandbox，可选接入 Vidu S2 Live。',
    tags: ['TIANGONG', 'VIDU S2', 'LAB'],
    route: '#/apps/companion',
    accent: 'rose',
    companion: true
  }
];

export const companionProject = apps.find((item) => item.id === 'companion');

export const voiceScenarios = [
  {
    id: 'carrier',
    caseStudy: {
      problem: '运营商客服收到的来电可能问宽带套餐、账单或故障。用户需要先拿到一个有用的答复，客服团队则需要能查到分流、答复和转人工依据。',
      decision: '我把咨询拆成套餐、账单、故障三个入口，设计了意图分流、公开规则直答和转人工记录。这个设计源于我在简历中记录的 WebCall、智能呼叫中心和通话指标定义经历。',
      tradeoff: '公开规则能回答时，我让快路径直接给事实；涉及账户或实际资费时，先核验，必要时转人工。用户插话时允许打断，让对话能及时切到正确的咨询主题。',
      result: '演示覆盖 3 类咨询入口。可用转写、命中规则、播报和转接事件验收路径；转接只在会话内记录，不接生产坐席。有效回复时延从用户说完计到浏览器播放有用答复。',
    },
    title: '运营商呼入咨询',
    direction: 'inbound',
    defaultVoice: 'Sarah · reassuring support',
    defaultVoiceId: 'EXAVITQu4vr4xnSDxMaL',
    defaultVoiceName: 'Sarah · Reassuring support',
    voiceGender: 'female',
    subtitle: '套餐、账单、故障与转人工',
    agentName: '小岚 · 运营商客服',
    agentRole: '呼入客服 · 运营商业务',
    avatar: { image: 'assets/avatars/carrier-lan.png', speakingImage: 'assets/avatars/carrier-lan-speaking.png', roleCode: 'LAN / 01', shortRole: '运营商客服', alt: '小岚，运营商语音客服原创角色', accent: 'cyan', signal: '套餐 · 账单 · 故障' },
    welcome: '您好，这里是运营商客服小岚。您可以直接说套餐、账单或宽带故障，我会边听边帮您查询。',
    accent: 'violet',
    prompt: '例如：我想查一下家用宽带套餐，最近经常断线。',
    workflow: ['接听与识别', '判断意图', '检索知识库', '生成答复', '转人工 / 结束'],
    knowledge: [['家庭宽带套餐 KB-021', '套餐资费、速率和合约期'], ['宽带故障排查 KB-044', '光猫、线路和预约上门规则'], ['人工转接策略 KB-008', '高风险和多次失败的升级条件']],
    examples: ['我想查一下家用宽带套餐', '我的宽带今天一直断线', '帮我转人工客服'],
    reply: '我先确认你的咨询类型，再从运营商知识库检索对应规则。如果是连续故障或需要修改合同，我会把上下文一起交给人工客服。'
  },
  {
    id: 'football',
    caseStudy: {
      problem: '语音测试用户希望连续作答并理解结果。如果助手记错轮次，或者把足球风格说成正式的人格诊断，用户就无法核对结果。',
      decision: '我用 5 轮问答组织测试，把答案映射到进攻、协作、决策和抗压维度，每轮先复述可观察的选择，再问下一题。简历中记录的内容搭建、语音状态和安全策略设计在这里用可体验的流程呈现。',
      tradeoff: '我用快路径推进题目和规则明确的结果，开放回答留给模型理解。打断允许用户纠正助手的复述。结果用回答中的行为倾向解释，统一标明为非官方风格测试。',
      result: '演示按 5 轮作答推进，可在会话中核对题号、用户回答和最终的风格解释。验收检查跳题、重复、插话和结果可解释性，结果不作心理诊断。',
    },
    title: '足球人格测试',
    direction: 'outbound',
    defaultVoice: 'Roger · casual and resonant',
    defaultVoiceId: 'CwhRBWXzGAHq8TQ4Fs17',
    defaultVoiceName: 'Roger · Laid-Back, Casual, Resonant',
    voiceGender: 'male',
    subtitle: '连续问答、轮次进度与人格结果',
    agentName: 'Leo · 足球人格教练',
    agentRole: '外呼互动测试',
    avatar: { image: 'assets/avatars/football-leo.png', speakingImage: 'assets/avatars/football-leo-speaking.png', roleCode: 'LEO / 02', shortRole: '足球人格教练', alt: 'Leo，足球人格语音教练原创角色', accent: 'amber', signal: '五轮 · 维度 · 解释' },
    welcome: '嗨，我是 Leo。现在有一通足球人格测试来电，整个过程大约五轮。你可以随时打断我，也可以说稍后再接。准备好了吗？',
    accent: 'orange',
    prompt: '例如：在球队落后时，我通常会先稳定队友再找机会。',
    workflow: ['欢迎与授权', '完成 5 轮问答', '记录人格维度', '生成评估结果', '分享球星风格'],
    knowledge: [['足球人格题库 KB-F01', '进攻、协作、决策和抗压四个维度'], ['结果解释模板 KB-F12', '人格维度到球星风格的解释规则'], ['安全与版权口径 KB-F19', '非官方赛事、非真人复刻的公开表达边界']],
    examples: ['我在落后时会先稳定队友', '我喜欢临场调整战术', '完成这一轮测试'],
    reply: '我会记录你的回答落在哪些人格维度，完成 5 轮后生成一份解释型结果。结果是风格参考，不是心理诊断，也不代表官方球员结论。'
  }
];

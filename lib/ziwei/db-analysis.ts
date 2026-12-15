export type TopicKey =
  | 'overview' | 'personality' | 'love' | 'career' | 'wealth' | 'health'
  | 'family' | 'children' | 'move' | 'friends' | 'home' | 'spirit' | 'parents';

// iztro zh-CN 宫位名：命宫保留「宫」字，其余无「宫」字，「交友」在 iztro 里叫「仆役」
export const TOPIC_PALACE_NAME: Record<TopicKey, string> = {
  overview:    '命宫',
  personality: '命宫',
  love:        '夫妻',
  career:      '官禄',
  wealth:      '财帛',
  health:      '疾厄',
  family:      '兄弟',
  children:    '子女',
  move:        '迁移',
  friends:     '仆役',
  home:        '田宅',
  spirit:      '福德',
  parents:     '父母',
};

export const TOPIC_LABEL: Record<TopicKey, string> = {
  overview:    '命格总览',
  personality: '性格特质',
  love:        '感情婚姻',
  career:      '事业职业',
  wealth:      '财富运势',
  health:      '健康状况',
  family:      '兄弟合伙',
  children:    '子女缘分',
  move:        '迁移外出',
  friends:     '人际贵人',
  home:        '田宅不动产',
  spirit:      '精神福德',
  parents:     '父母长辈',
};

// 自建研读卡，供知识库、单盘和双盘共用。
export const STAR_LENS: Record<string,string> = {
  紫微:'统筹与授权，留意是否把责任都揽在自己手上',
  天机:'规划和应变，留意计划是否频繁改变',
  太阳:'主动表达和付出，留意付出能否被看见',
  武曲:'执行和资源分配，留意结果之外的感受',
  天同:'舒适与和谐，留意是否回避困难的决定',
  廉贞:'原则和边界，留意规则能否说清楚',
  天府:'积累与保管，留意稳妥和灵活之间的取舍',
  太阴:'细节和安全感，留意未直接表达的需要',
  贪狼:'兴趣与社交，留意精力是否过于分散',
  巨门:'辨析和沟通，留意质疑是否带来误会',
  天相:'协调和公平，留意双方期待是否对等',
  天梁:'照顾与指导，留意建议是否留给对方选择',
  七杀:'决断与独立，留意快速行动前是否充分沟通',
  破军:'调整旧有安排，留意改变的代价与退路',
};
export const GUIDE: Record<TopicKey,string> = {
  overview:'把命宫的处事方式与财帛、官禄、迁移三宫对照，看看哪些倾向在不同场合反复出现。',
  personality:'比较压力下的第一反应和平时的选择，两者有什么差别？',
  love:'遇到分歧时，双方需要先听到理解，还是先约定下一步？',
  career:'回看一次顺利的合作，自己负责的是决策、协调还是具体执行？',
  wealth:'把获得资源与保留资源分开看，哪些开支最难提前安排？',
  health:'仅作生活节奏的观察。疲劳时是否留出了休息时间？身体不适请咨询医生。',
  family:'共同办事时，责任与决定权如何分配？',
  children:'在陪伴或带领晚辈时，什么时候适合放手让对方尝试？',
  move:'比较熟悉环境与陌生环境，哪些能力在外出后更常用？',
  friends:'长期合作中，谁发起、谁跟进，双方怎样确认承诺？',
  home:'居住空间里，稳定、独处和共享各占多少分量？',
  spirit:'独处或社交之后，哪种活动更能恢复精力？',
  parents:'长辈的经验与自己的选择不一致时，怎样保留彼此的空间？',
};

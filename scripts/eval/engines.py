import json,sys
from ziweiforge import build_chart
from ziweiforge.chart.builder import (wu_xing_ju,wu_hu_dun_yin,ziwei_position,
    ZIWEI_SERIES,ZIWEI_OFFSET,TIANFU_SERIES,TIANFU_OFFSET,_tianfu_position)
result={'zhenyi':[], 'forge':[], 'diagnostic':[]}
count=0
for line in sys.stdin:
    d=json.loads(line)
    y,m,day,h,g=[d[k] for k in ('year','month','day','hour','gender')]
    c=build_chart(y,m,day,h*2,0,gender=g)
    original=str(c.lunar)
    d['forge']=[c.ming_branch,c.body_branch,c.ju_name,[sorted(s.name for s in c.by_branch(i).main_stars) for i in range(12)]]
    if c.lunar.is_leap and c.lunar.day>15:
        c=build_chart(y,m,day,h*2,0,gender=g,leap_month_next=True)
    # Diagnostic only: count forward from Yin in the 12-branch cycle before reducing by 10.
    ju=wu_xing_ju((wu_hu_dun_yin(c.year_gan)+(c.ming_branch-2)%12)%10,c.ming_branch)
    zi=ziwei_position(c.lunar.day,ju)
    seats=[[] for _ in range(12)]
    for star,off in zip(ZIWEI_SERIES,ZIWEI_OFFSET):
        seats[(zi-off)%12].append(star)
    for star,off in zip(TIANFU_SERIES,TIANFU_OFFSET):
        seats[(_tianfu_position(zi)+off)%12].append(star)
    d['diagnostic']=[c.ming_branch,c.body_branch,['','','水二局','木三局','金四局','土五局','火六局'][ju],list(map(sorted,seats))]
    for name in result:
        diff=[k for k,a,b in zip(['命宫','身宫','五行局','主星'],d['local'],d[name]) if a!=b]
        if diff:result[name].append([y,m,day,h,diff,original])
    count+=1
print(json.dumps({'n':count,'diff':result},ensure_ascii=False))
if count!=480:sys.exit(1)

// g++ -O3 -std=c++17 body.cpp -o body ; zstd -dc --long=27 shard.zst | ./body
// Specialized for final-edition: read one bounded JSONL record, never retain source text.
#include <stdexcept>
#include <cstdio>
#include <cstdlib>
#include <map>
#include <string>
#include <string_view>
#include <vector>
using namespace std;
using V=string_view;
map<string,long long> stats;
size_t seek(V s,V key,size_t pos=0) {
 auto i=s.find(key,pos);
 if(i==V::npos) throw runtime_error(string(key));
 return i+key.size();
}
V value(V s,V key,size_t pos=0){
 auto i=seek(s,key,pos);
 auto j=s.find('"',i);
 while(j!=V::npos && s[j-1]=='\\') j=s.find('"',j+1);
 if(j==V::npos) throw runtime_error("truncated field");
 return s.substr(i,j-i);
}
int main(){
 char *buf=nullptr;size_t cap=0;ssize_t n;
 long count=0;
 while((n=getline(&buf,&cap,stdin))>0){
  V row(buf,n);
  auto dx=seek(row,",\"daxian\":");
  auto yr=seek(row,",\"liunian\":",dx);
  auto end=seek(row,",\"flow12\":",yr);
  auto natal=row.substr(seek(row,",\"natal\":",0),dx-seek(row,",\"natal\":",0)-10);
  for(string topic:{"overview","personality","love","career","wealth","health","family","children","move","friends","home","spirit","parents"}){
   V text=value(natal,"\""+topic+"\":\"");
   stats["natal/"+topic+"/bytes"]+=text.size();
   for(string term:{"独立","管理","沟通","冲突","压力","变动","稳定","贵人","积蓄","开支","外地","计划"}){
    auto i=text.find(term);
    if(i==V::npos) continue;
    V prefix=text.substr(i>12?i-12:0,min(i,size_t(12)));
    string type="提及";
    for(V neg:{"没有","并非","不宜","缺乏","不会","不是","不能"}) if(prefix.find(neg)!=V::npos) type="附近否定";
    for(V cond:{"如果","若","除非","只有","一旦"}) if(prefix.find(cond)!=V::npos) type="附近条件";
    stats["natal/"+topic+"/"+term+"/"+type]++;
   }
  }
  for(int mode=0;mode<2;mode++){
   V range=mode?row.substr(yr,end-yr):row.substr(dx,yr-dx);
   size_t pos=0;
   int sections=0;
   while((pos=range.find("\"palace\":\"",pos))!=V::npos){
    auto palace=value(range,"\"palace\":\"",pos);
    auto last=seek(range,"\"parents\":\"",pos);
    auto finish=seek(range,"\"}",last);
    V text=range.substr(last,finish-last);
    V tag="整格判档：";
    auto start=text.find(tag);
    string grade="未列判档";
    if(start!=V::npos){
     start+=tag.size();
     auto stop=text.find("（",start);
     if(stop!=V::npos && stop-start<=21) grade=string(text.substr(start,stop-start));
    }
    stats[string(mode?"year/":"decade/")+string(palace)+"/"+grade]++;
    pos=finish;sections++;
   }
   if(sections!=(mode?120:12)) {fprintf(stderr,"unexpected periods %d at %ld\n",sections,count);return 2;}
  }
  count++;
 }
 free(buf);
 for(auto &kv:stats)printf("%s\t%lld\n",kv.first.c_str(),kv.second);
 fprintf(stderr,"%ld charts\n",count);
 return count==8640?0:1;
}


"use strict";
/* ===== 核心邏輯（偵測 / 取代 / ZIP / Office XML / PDF 產生）===== */
const CATEGORIES=["人名","公司","電話","身分證","地址","帳號","Email","生日","印章","簽名","其他"];
const CAT_ORDER={}; CATEGORIES.forEach((c,i)=>CAT_ORDER[c]=i);
const PALETTE=["#ffe066","#ffc078","#8ce99a","#ffa8c5","#a5d8ff","#ffd43b","#b197fc","#63e6be","#f3a683","#a9e34b","#e599f7","#74c0fc"];

function escXml(s){return String(s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");}
function unescXml(s){return String(s).replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#(\d+);/g,(m,n)=>String.fromCodePoint(+n)).replace(/&#x([0-9a-fA-F]+);/g,(m,n)=>String.fromCodePoint(parseInt(n,16))).replace(/&amp;/g,"&");}
function escHtml(s){return escXml(s);}

function validTwId(id){
  const map={A:10,B:11,C:12,D:13,E:14,F:15,G:16,H:17,I:34,J:18,K:19,L:20,M:21,N:22,O:35,P:23,Q:24,R:25,S:26,T:27,U:28,V:29,W:32,X:30,Y:31,Z:33};
  if(!/^[A-Z][12]\d{8}$/.test(id))return false;
  const n=map[id[0]];let sum=Math.floor(n/10)+ (n%10)*9;
  const w=[8,7,6,5,4,3,2,1];
  for(let i=0;i<8;i++)sum+= (+id[1+i])*w[i];
  sum+= +id[9];
  return sum%10===0;
}

const SURNAMES="陳林黃張李王吳劉蔡楊許鄭謝郭洪曾邱廖賴周徐蘇葉莊呂江何蕭羅高潘簡朱鍾彭游詹胡施沈余盧梁趙顏柯翁魏孫戴范方宋鄧杜傅侯曹薛丁卓馬董唐藍石蔣田康邢古文池阮武莫賀邵孟秦湯尹黎易常龔龐樊蘭殷陶翟安倪嚴牛溫蘆季俞章魯葛伍韋申尤畢聶叢焦向柳路岳齊梅辛管祝左涂谷祁時舒耿牟卜關苗凌費紀靳盛童甄項曲陽裴席衛查屈鮑位覃霍隋植甘景薄單包司柏寧桂閔姜崔譚陸汪金賈夏付白鄒熊閻段雷龍史顧毛郝萬錢孔湯卓藍蔣田康邢古文池阮武莫賀邵孟秦湯尹黎易常龔龐樊蘭殷陶翟安倪嚴牛溫蘆季俞章魯葛伍韋申尤畢聶叢焦向柳路岳齊梅辛管祝左涂谷祁時舒耿牟卜關苗凌費紀靳盛童甄項曲陽裴席衛查屈鮑位覃霍隋植甘景薄單包司柏寧桂閔姜崔譚陸汪金賈夏付白鄒熊閻段雷龍史顧毛郝萬錢孔湯";
const COMPOUND_SURNAMES=["歐陽","司馬","上官","諸葛","夏侯","皇甫","尉遲","公孫","慕容","長孫","宇文","司徒","司空","令狐","鍾離","東方","西門","南宮","獨孤","軒轅","澹台","公冶","太史","申屠","公羊","仲孫","軒轅","令狐","鍾離","宇文","長孫","慕容","鮮于","閭丘","司徒","司空","亓官","司寇","仉督","子車","顓孫","端木","巫馬","公西","漆雕","樂正","壤駟","公良","拓拔","夾谷","宰父","穀梁","晉楚","閆法","汝鄢","涂欽","段干","百里","東郭","南門","呼延","歸海","羊舌","微生","梁丘","左丘","東門","西門","商牟","佘佴","伯賞","南宮","墨哈","譙笪","年愛","陽佟"];
const NAME_BLACK=["資本","成本","費用","支出","管理","共同","目前","申貸","擴大","貸款","授信","金額","農會","公司","牧場","銀行","基金","規定","辦理","家庭","經營","養殖","畜牧","設施","設備","機器","購置","興建","資金","需求","說明","切結","出具","出員","協助","農民","總額","額度","期限","參貸","轉介","主辦","聯合","支應","所需","用途","文件","資料","內容","期間","付款","約定","其他","雙方","合約","契約","服務","金額","新台幣","中華","民國","地址","電話","簽名","蓋章","日期","以下","簡稱","身分","統一","帳號","出生","先生","小姐","女士","同意","確認","保證","承諾","負責","提供","支付","給付","交付","遵守","違反","解除","終止","通知","指定","匯入","每月","每年","申請","家庭","農場","肉雞","土地","坐落","名稱","門牌","號碼","地號","重光","斗南","雲林","高雄","茄定","古坑","關係","單位","配偶","職稱","部門","服務單位","現職","年齡","學歷","經歷","婚姻","性別","國籍","戶籍","親屬","家屬","子女","父母","兄弟","姐妹","職務","部門別","關係別"];
const NAME_PARTICLES="之及以為的與或是在於將應須得並且了嗎呢吧啊被把從到對向給讓使由因所其此該本各每";
/* 財務科目與文件結構標籤不是人名：幾何推測欄、表格姓名欄、候選清單
   繞過姓氏驗證時靠這層擋（營業收入/稅前淨利/職業/備註型誤遮）。 */
const GENERIC_TERM_EXACT=new Set(["營業收入","營業成本","營業費用","營業利益","營業外收入","營業外支出","稅前淨利","稅後淨利","本期淨利","本期淨損","淨利","淨損","毛利","毛利率","營收","收入","支出","成本","費用","折舊","攤提","攤還本息","攤還","本息","本金","利息","利率","手續費","違約金","罰息","滯納金","保險費","稅捐","規費","租金","薪資","資產","負債","權益","股東權益","保留盈餘","資本公積","現金流量","應收帳款","應付帳款","應收票據","應付票據","存貨","餘額","合計","小計","總計","金額","科目","年度","項目","職業","備註","審理意見","審查意見","核貸意見","意見","學歷","經歷","經歷背景","背景","年收入","收入證明文件","收入證明","條件","說明","存款","活期存款","定期存款","活期","定期","授信","申請","批覆","保證","擔保","借款","連帶","戶籍","通訊","出生","出生年次","地址","電話","姓名","戶名","關係","單位","職稱","部門","性別","年齡","婚姻","國籍","現職","服務單位","工作","種植","收購","家庭","經營","養殖","畜牧","農業","農民","高中","高職","專科","大學","國中","國小","碩士","博士","學士","中學","小學","學校","醫院","銀行","公司","工廠","市場","社區","社會","政府","機關","配偶","子女","父母","兄弟","姐妹","年次","期間","額度","期限","用途","來源","還款來源","償債能力","獲利能力","財務結構","營運狀況","負債比率","流動比率","速動比率","存貨週轉","應收週轉","資產報酬","股東報酬","淨值","資本額","實收資本","登記資本","周轉金","營運資金","購置設備","興建廠房","廠房","設備","機器","土地","建物","房屋","車輛","機具","專利","商標","權利","義務","責任","風險","策略","目標","計畫","預算","決算","結算","申報","查核","審計","稽核","法遵","風管","徵信","催收","法務","訴訟","執行","查封","拍賣","分配","清償","抵銷","提存","假扣押","假處分","強制執行","逕行","保留","獲利","營運","廚餘","養豬","經營場","養豬場"]);
const GENERIC_TERM_RE=/(營業收入|營業成本|營業費用|營業利益|稅前|稅後|淨利|淨損|毛利|營收|折舊|攤提|攤還|本息|利息|本金|餘額|合計|總計|小計|盈餘|公積|帳款|票據|存貨|負債|資產|權益|現金流|審理|審查|核貸|意見|職業|備註|科目|年度|項目|金額|學歷|經歷|背景|年收入|條件|說明|存款|授信|批覆|擔保|借款|連帶|戶籍|通訊|出生|地址|電話|姓名|戶名|關係|單位|職稱|部門|性別|年齡|婚姻|國籍|現職|家庭|經營|養殖|畜牧|農業|農民|種植|收購|資本|資金|貸款|保證|申請|負責|提供|參與|擔任|任職|服務|工作|居住|現居|配偶|子女|父母|兄弟|姐妹|高中|高職|專科|大學|國中|國小|碩士|博士|學士|中學|小學|學校|醫院|銀行|公司|工廠|市場|社區|社會|政府|機關|收入|支出|成本|費用|還款|償債|獲利|營運|財務|比率|週轉|報酬|淨值|周轉金|廠房|設備|機器|土地|建物|房屋|車輛|機具|專利|商標|權利|義務|責任|風險|策略|目標|計畫|預算|決算|結算|申報|查核|審計|稽核|徵信|催收|法務|訴訟|執行|查封|拍賣|分配|清償|抵銷|提存|假扣押|假處分|強制|逕行|保留|廚餘|養豬)/;
function isGenericTerm(v){
v=String(v||"").replace(/[\s　]/g,"");
if(!v)return false;
if(GENERIC_TERM_EXACT.has(v))return true;
if(NAME_BLACK.some(b=>v===b||v.includes(b)))return true;
return GENERIC_TERM_RE.test(v);
}
function isValidName(v){
if(!v||v.length<2||v.length>4)return false;
if(!/^[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]+$/.test(v))return false;
if(isGenericTerm(v))return false;
const compound=COMPOUND_SURNAMES.some(s=>v.startsWith(s));
if(!compound&&!SURNAMES.includes(v[0]))return false;
if(compound&&v.length<3)return false;
for(const b of NAME_BLACK)if(v.includes(b))return false;
for(const ch of v.slice(compound?2:1))if(NAME_PARTICLES.includes(ch))return false;
return true;
}
const NAME_CONT=["借戶","連保人","保證人","借款人","第參人","第三人","申請人","負責人","聯絡人","債務人","申請","申貸","家庭","同意","簽名","先生","小姐","女士","身分","身份","地址","電話","出生","統一","帳號","以下","簡稱","負責","經營","養殖","目前","資本","成本","共同","出具","切結","保證","承諾","提供","支付","給付","交付","遵守","違反","解除","終止","通知","指定","匯入","每月","每年","確認","經歷","學歷","戶籍","通訊","年收入","職業","現職","配偶","子女","參與","擔任","任職","居住","現居","服務","工作","種植","收購","於","在","為","之","的","及","與","向","已","將","應","須","是","有","無","並","且","或","等","人","君"];
function nameBoundaryOk(rest){
if(!rest)return true;
const c=rest[0];
if(/[\s，。；：、！？,.!?;:()（）\[\]「」『』0-9$＄#@]/.test(c))return true;
return NAME_CONT.some(w=>rest.startsWith(w));
}
function nameCandidateAt(t,pos){
// collect up to 5 han chars, allowing single spaces between (OCR 王 小 明)
let chars="",i=pos,endPos=[];
while(i<t.length&&chars.length<5){
const c=t[i];
if(/[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/.test(c)){chars+=c;i++;endPos.push(i);}
else if((c===" "||c==="　")&&chars.length>0&&/[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]/.test(t[i+1]||"")){i++;}
else break;
}
if(chars.length<2)return null;
const compound=COMPOUND_SURNAMES.some(s=>chars.startsWith(s));
const order=compound?[4,3,2]:[3,4,2];
for(const len of order){
if(len>chars.length)continue;
const v=chars.slice(0,len);
if(!isValidName(v))continue;
const rest=t.slice(endPos[len-1]);
if(nameBoundaryOk(rest))return {value:v,start:pos,end:endPos[len-1]};
}
return null;
}
function cleanOrg(v){
const seps=["案由","主旨","企網轉帳","網銀轉帳","轉帳","匯款","存款","提款","收款","付款","所送","所提","所報","所申請","送件","資料管轄機關","謄本核發機關","管轄機關","核發機關","另有","還有","以及","包含","委由","名稱為","名稱","主辦","參貸","轉介","協助","經營","借款人","申請人","保證人","負責人","有關","相關","上述","前述","其他","為","由","向","經","於","在","與","及","和","之","的","將","被","把","從","對","給","讓","使","因","所","其","該","本","各","貴","我","用途","辦理","證明書","申請辦理"];
let changed=true;
while(changed){changed=false;
for(const s of seps){
const idx=v.lastIndexOf(s);
if(idx>0&&v.length-(idx+s.length)>=4){v=v.slice(idx+s.length);changed=true;}
else if(idx===0&&v.length-s.length>=4){v=v.slice(s.length);changed=true;}
}
}
return v;
}
const ORG_GENERIC_PREFIX=["家庭","擴大","興建","購置","經營","協助","相關","有關","本","該","貴","各","其他","上述","前述","畜牧","養殖","農業","發展","聯合","主辦","參貸"];
const ORG_SUFFIXES=["股份有限公司","有限公司","（股）公司","(股)公司","（有）公司","(有)公司","股份有限","股份有","有限公","機械廠","畜牧場","基金會","合作社","企業社","事務所","工作室","信用合作社","合作金庫","分行","分社","農會","牧場","農場","銀行","商行","協會","漁會","信用部","工廠","行號","診所","醫院","學校","公司","廠","行","社","店","場"];
const ORG_GENERIC_EXACT=["工廠","機械","設備","設施","消防","安全","食品","電子","科技","實業","企業","工業","商業","貿易","市場","停車","廣場","球場","操場","會場","現場","農場","牧場","同行","外行","本廠","該廠","分廠","總廠","廠房","社區","社會","社團","商店","便利","百貨","餐廳","飯店","旅店","藥局","診所","屠宰工廠","指定工廠"];
function isValidOrg(v){
if(!v||v.length<4||v.length>34)return false;
const suffix=ORG_SUFFIXES.find(s=>v.endsWith(s));
if(!suffix)return false;
const prefix=v.slice(0,v.length-suffix.length);
if(prefix.length<2)return false;
// generic facility nouns / government land & household offices are not companies
if(v.endsWith("指定工廠")||v.includes("屠宰工廠")||/(屠宰|指定|加工|製造)工廠$/.test(v))return false;
if(/(地政事務所|戶政事務所)$/.test(v))return false;
if(/^(所送|所提|所報|送)/.test(v))return false;
// law names （銀行法/公司法…) and 計入…限額 phrasing are not companies;
// bare/generic branch references （本分行/主辦分行/分行說明） are not branch names.
if(/(計入|法令|法規|法律|辦法)/.test(prefix)||/法$/.test(prefix))return false;
if((suffix==="分行"||suffix==="分社")&&(/^(本|該|各|貴|我|其|主辦|參貸|送件|經辦|承辦|原|新|舊|分)$/.test(prefix)||/(往來|情形|說明|協理|經理|主任|申請|批覆|金融機構|分行|主辦|參貸)/.test(prefix)))return false;
if(/(應屬|尚屬|還款|可行|評估|債務|履行|執行名義|保全|抵押|損害|賠償|取得執行)/.test(prefix))return false;
if(ORG_GENERIC_EXACT.includes(v)||ORG_GENERIC_EXACT.includes(prefix))return false;
if(suffix.length===1&&(v.length<4||/(本|該|貴|我|其|各|分|總)$/.test(prefix)))return false;
if(ORG_GENERIC_PREFIX.some(p=>prefix===p||prefix.endsWith(p)&&prefix.length<=p.length+1))return false;
if(/^(本|該|貴|我|其|各|有關|相關)/.test(prefix))return false;
  if(/(本|該|貴|我|其|各)$/.test(prefix))return false;
if(/(資本|成本|費用|支出|管理|共同|目前|申貸|擴大|貸款|授信|金額|規定|辦理|資金|需求|廠房|市場|社區|社會|行銷|行情)/.test(prefix))return false;
if(suffix.length===1&&/(與|及|之|的)/.test(prefix))return false;
// 部會/政府計畫泛稱不是公司（農業部廚餘養豬場型）；有專名的合作社/畜牧場不受影響
if(/^(農業部|農委會|行政院|內政部|經濟部|財政部|交通部|教育部|衛生福利部|勞動部|環境部|文化部|法務部|外交部|國防部|縣政府|市政府|鄉公所|鎮公所|區公所|政府|機關)/.test(prefix))return false;
if(/廚餘/.test(prefix))return false;
// 單字後綴（行/社/場/廠/店）最容易把一般句子誤判成公司，驗證從嚴：
// 法律動詞片語（未清償前不得逕行/假處分或強制執行）、獲利保留片語
// （營運獲利保留於社）、泛稱設施（或農業經營場）都不是公司名；
// 真正的合作社/企業社/畜牧場/機械廠/商行是複合後綴，不走這條。
if(suffix.length===1){
  if(/^(或|及|與|且|並|而|但|若|如|經|由|向|對|為|在|於|將|被|把|從|到|給|讓|使|因|所|其|該|本|各|每|未|不|得|應|須|可|能|會|要|請|准|核|查|審|議|決|案)/.test(prefix))return false;
  if(/(逕|強制|假處分|假扣押|處分|執行|清償|償還|履行|債務|抵押|擔保|訴訟|查封|拍賣|扣押|提存|債權|連帶|保證|授信|貸款|借款|還款|攤還|本息|利息|違約|罰息|催收|逾期|退票|聯徵|徵信|鑑價|估價|不得|保留|獲利|營運|廚餘)/.test(prefix))return false;
  if(/(或|及|與|之|的|於|在|為|被|將|應|須|得|未|不)/.test(prefix))return false;
  // 泛稱設施：prefix 本身就是泛稱描述（經營場/養豬場/加工場/農業經營場型），
  // 有專名頭的（青山養豬場型）不擋
  if(/^(經營|農業經營|農業|畜牧|養殖|養豬|養雞|養鴨|養牛|養羊|加工|製造|屠宰|指定|示範|推廣|輔導|補助|停車|廣|球|操|會|現|市|商|賣|展示|體驗|實習|訓練|考|賽|劇|影|秀|夜|日|早|晚|全|半|進|出|入|退|登|亮|冷|熱|暖|散|收|開|閉|終|前|後|左|右|內|外|大|小|新|舊|本|該|各|每|餘)/.test(prefix))return false;
  // 泛稱描述前只有一字專名頭（餘養豬場型，多半是長詞被截斷的殘段）不算公司
  {const dm=prefix.match(/^(.*?)(養豬|養雞|養鴨|養牛|養羊|畜牧|養殖|經營|加工|製造|屠宰)$/);
   if(dm&&dm[1].length<2)return false;}
}
return true;
}


/* 職稱：姓+職稱+名（陳襄理信榮型）與職稱後姓名；職稱本身保留可讀，姓名遮掉 */
const TITLES=["副理事長","理事主席","理事長","總幹事","董事長","總經理","副總經理","主任","襄理","經理","副理","協理","專員","秘書","會計","出納","主席","科長","股長","課長","組長","部長","局長","處長","院長","校長","顧問","律師","會計師","地政士","里長","小姐","先生","女士"];
const TITLE_GIVEN_BLACK=["辦公","會議","表示","說明","指出","認為","陪同","蒞臨","出席","列席","主持","報告","簽名","蓋章","核准","核定","同意","確認","辦理","處理","負責","管理","業務","部門","單位","關係","配偶","兒子","女兒","父親","母親","先生","小姐","女士","主任","經理","主席","秘書","會計","出納","專員","顧問","助理"];
function parseTitleName(v){
  for(const title of TITLES){
    const i=v.indexOf(title);
    if(i<1)continue;
    const surname=v.slice(0,i),given=v.slice(i+title.length);
    const comp=COMPOUND_SURNAMES.includes(surname);
    if(!comp&&!(surname.length===1&&SURNAMES.includes(surname)))continue;
    if(given.length<1||given.length>2)continue;
    if(!/^[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]+$/.test(given))continue;
    if(TITLE_GIVEN_BLACK.some(b=>given.includes(b)))continue;
    return {surname,title,given};
  }
  return null;
}
const TITLE_CONT=/^[\s，。；：、！？,.!?;:()（）\[\]「」『』0-9]|^(陪同|蒞臨|表示|說明|指出|認為|主持|出席|列席|報告|簽名|蓋章|核准|同意|確認|辦理|負責|為|是|已|將|於|在|向|對|並|且|或|及|與|和|等|的|之|人|君|小姐|先生|女士)/;
function titleNameAt(t,titleStart,title){
  // surname immediately before title (compound first)
  let surname=null;
  if(titleStart>=2&&COMPOUND_SURNAMES.includes(t.slice(titleStart-2,titleStart)))surname=t.slice(titleStart-2,titleStart);
  else if(titleStart>=1&&SURNAMES.includes(t[titleStart-1]))surname=t[titleStart-1];
  if(!surname)return null;
  const pos=titleStart+title.length;
  for(const len of [2,1]){
    const given=t.slice(pos,pos+len);
    if(given.length<len)continue;
    if(!/^[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]+$/.test(given))continue;
    if(TITLE_GIVEN_BLACK.some(b=>given.includes(b)))continue;
    if(NAME_BLACK.some(b=>given.includes(b))||isGenericTerm(given))continue;
    for(const ch of given)if(NAME_PARTICLES.includes(ch))return null;
    const rest=t.slice(pos+len);
    if(!rest||TITLE_CONT.test(rest))
      return {value:surname+title+given,start:titleStart-surname.length,end:pos+len};
  }
  return null;
}
/* 表格欄位標題：姓名欄下的儲存格視為人名（生僻字也算），統一編號欄視為統編 */
const TABLE_REL_WORDS=["理事主席","理事","主席","配偶","兒子","女兒","父親","母親","兄弟","姐妹","關係","單位","職稱","部門","本人","同上","無","空白","保證人","借戶","負責人"];
function tableHeaderKind(cell){
  const v=String(cell||"").replace(/[\s　]/g,"");
  if(!v)return null;
  if(v==="姓名"||/(借戶|保證人|連保人|負責人|代表人|聯絡人|承辦人|債務人|申請人|借款人|配偶|戶名|存款人|收款人)姓名$/.test(v))return "name";
  if(/^(統一編號|統編|統一編號碼)$/.test(v))return "tax";
  if(/^(身分證字號|身份證字號|身分證號|身份證號)$/.test(v))return "id";
  return null;
}
function isTableNameCell(v){
  v=String(v||"").replace(/[\s　]/g,"");
  if(v.length<2||v.length>4)return false;
  if(!/^[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]+$/.test(v))return false;
  if(TABLE_REL_WORDS.some(w=>v===w||v.includes(w)))return false;
  if(isGenericTerm(v))return false;
  if(NAME_BLACK.some(b=>v.includes(b)))return false;
  if(tableHeaderKind(v))return false;
  return true;
}
/* 表格列標籤：標籤格右邊那一格就是值（授信戶概況表型） */
const ROW_NAME_LABELS=["配偶兼連帶保證人兼擔保物提供人","連帶保證人兼擔保物提供人","借款人兼擔保物提供人","保證人兼擔保物提供人","配偶兼連帶保證人","擔保物提供人","連帶保證人","連帶債務人","共同借款人","主債務人","從債務人","借款人","保證人","連保人","借戶","債務人","申請人","申貸人","抵押人","設定義務人","義務人","授信戶","存款戶","戶主","負責人","實際負責人","代表人","聯絡人","承辦人","配偶","姓名"];
const ROW_ADDR_LABELS=["戶籍地址","通訊地址","現住地址","居住地址","聯絡地址","營業地址","公司地址","登記地址","地址","住址","戶籍地","通訊處","所在地"];
const ROW_ACCT_LABELS=["案件編號","授信戶號","授信戶編號","貸款帳號","放款帳號","存款帳號","保證帳號","帳號","戶號","案號","借據號碼","契約編號","申請編號","客戶編號"];
function rowLabelKind(cell){
  const v=String(cell||"").replace(/[\s　:：]/g,"");
  if(!v||v.length>20)return null;
  if(ROW_NAME_LABELS.includes(v))return "name";
  if(ROW_ADDR_LABELS.includes(v))return "address";
  if(ROW_ACCT_LABELS.includes(v))return "account";
  if(v==="出生年次"||v==="出生年")return "birthyear";
  if(/^(聯絡電話|行動電話|手機|電話|傳真)$/.test(v))return "phone";
  return null;
}
function detectTableRows(rows){
  const out=[];const seen=new Set();
  const push=(cat,value)=>{const k=cat+"|"+value;if(!seen.has(k)){seen.add(k);out.push({cat,value});}};
  let colKind=null,rowsLeft=0;
  for(const row of rows){
    if(!row)continue;
    const cells=row.map(c=>String(c==null?"":c).trim());
    // 列標籤 → 右邊第一個非空格是值
    cells.forEach((cell,ci)=>{
      const kind=rowLabelKind(cell);if(!kind)return;
      let val="";
      for(let j=ci+1;j<cells.length;j++){if(cells[j]){val=cells[j];break;}}
      if(!val||rowLabelKind(val))return;
      const flat=val.replace(/[\s　]/g,"");
      if(kind==="name"){
        const cand=nameCandidateAt(flat,0);
        if(cand&&cand.start===0)push("人名",cand.value);
        else{const bare=flat.replace(/[（(][^）)]*[）)]/g,"");if(isTableNameCell(bare))push("人名",bare);}
      }else if(kind==="address"){
        if(flat.length>=6&&flat.length<=44&&/(縣|市)/.test(flat)&&/(鄉|鎮|區|路|街|村|里|鄰|號|段|地號)/.test(flat))push("地址",flat);
      }else if(kind==="account"){
        if(/^[A-Za-z0-9][A-Za-z0-9\-]{4,24}$/.test(flat)&&/\d/.test(flat))push("帳號",flat);
      }else if(kind==="birthyear"){
        const mm=flat.match(/(\d{2,3}年次?)/);if(mm)push("生日",mm[1].includes("年次")?mm[1]:mm[1]+"次");
      }else if(kind==="phone"){
        if(/^[0-9()\-\s]{8,16}$/.test(val)&&val.replace(/\D/g,"").length>=8)push("電話",flat);
      }
    });
    const kinds=cells.map(tableHeaderKind);
    const nameCols=kinds.filter(k=>k==="name").length;
    const headerLike=cells.filter(c=>c&&c.replace(/[\s　]/g,"").length<=8).length;
    if(nameCols>=1&&(kinds.some(k=>k==="tax"||k==="id")||headerLike>=2)){
      colKind=kinds;rowsLeft=60;continue;
    }
    if(!colKind||rowsLeft<=0)continue;
    if(cells.every(c=>!c)){colKind=null;continue;}
    if(cells.some(c=>c.length>40)){colKind=null;continue;}
    rowsLeft--;
    cells.forEach((cell,ci)=>{
      const kind=colKind[ci];if(!kind||!cell)return;
      const v=cell.replace(/[\s　]/g,"");
      if(kind==="name"&&isTableNameCell(v))push("人名",v);
      else if(kind==="tax"&&/^\d{8}$/.test(v))push("其他",v);
      else if(kind==="id"&&/^[A-Za-z][12]\d{8}$/.test(v))push("身分證",v.toUpperCase());
    });
  }
  return out;
}
function docxTableRows(files){
  const dec=new TextDecoder("utf-8");const allRows=[];
  for(const [name,data] of files){
    if(!/^word\/(document|header\d*|footer\d*)\.xml$/.test(name))continue;
    const xml=dec.decode(data);
    // scan tables with depth so nested tables do not break row parsing
    const tokenRe=/<w:tbl(?:\s[^>]*)?>|<\/w:tbl>|<w:tr(?:\s[^>]*)?>|<\/w:tr>|<w:tc(?:\s[^>]*)?>|<\/w:tc>/g;
    let m,tblDepth=0,row=null,cell=null;
    while((m=tokenRe.exec(xml))){
      const tok=m[0];
      if(/^<w:tbl/.test(tok))tblDepth++;
      else if(tok==="</w:tbl>"){tblDepth--;if(tblDepth===0){row=null;cell=null;}}
      else if(tblDepth===1&&/^<w:tr/.test(tok))row=[];
      else if(tblDepth===1&&tok==="</w:tr>"){if(row)allRows.push(row);row=null;}
      else if(tblDepth===1&&row&&/^<w:tc/.test(tok))cell={start:tokenRe.lastIndex};
      else if(tblDepth===1&&row&&cell&&tok==="</w:tc>"){
        const frag=xml.slice(cell.start,m.index);
        const span=+(frag.match(/<w:gridSpan[^>]*w:val="(\d+)"/)||[])[1]||1;
        const vMerge=/<w:vMerge(?:\s[^>]*)?\/>/.test(frag)&&!/<w:vMerge[^>]*w:val="restart"/.test(frag);
        let text="";
        const tRe=/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;let tm;
        while((tm=tRe.exec(frag)))text+=unescXml(tm[1]);
        row.push(vMerge?"":text.trim());
        for(let i=1;i<span;i++)row.push("");
        cell=null;
      }
    }
  }
  return allRows;
}
function detectTablesDocx(files){return detectTableRows(docxTableRows(files));}
function detectTablesXlsx(files){
  const dec=new TextDecoder("utf-8");
  const shared=files.has("xl/sharedStrings.xml")?xlsxSharedStrings(dec.decode(files.get("xl/sharedStrings.xml"))):[];
  const styles=xlsxStyles(files);const out=[];const seen=new Set();
  for(const sh of xlsxSheets(files)){
    if(!files.has(sh.path))continue;
    const grid=xlsxSheetGrid(files,sh.path,shared,styles);
    const rows=[];
    for(let r=0;r<=grid.maxRow;r++){
      const row=grid.rows.get(r);const cells=[];
      for(let c=0;c<=grid.maxCol;c++)cells.push(row&&row.cells.has(c)?row.cells.get(c).value:"");
      rows.push(cells);
    }
    for(const d of detectTableRows(rows)){
      const k=d.cat+"|"+d.value;
      if(!seen.has(k)){seen.add(k);out.push(d);}
    }
  }
  return out;
}

/* detect(text) -> [{cat,value}] unique, in category order.
人名採保守偵測：強上下文 + 台灣常見姓氏 + 黑名單，寧可漏抓不用猜。 */
function detect(text){
const found=new Map();
const add=(cat,value,start,end)=>{
if(!value)return; value=String(value).trim();
if(value.length<2)return;
const norm=value.replace(/\s+/g,"");
const k=cat+"|"+norm;
if(!found.has(k))found.set(k,{cat,value:norm,spans:[]});
if(start!=null&&end!=null)found.get(k).spans.push([start,end]);
};
let t=text||"";
// standard boilerplate / assessment phrasing is never de-identified.
// Blank excluded spans (same length, offsets preserved) before detection.
{
  const blank=(str,a,b)=>str.slice(0,a)+" ".repeat(b-a)+str.slice(b);
  const phrases=["為還款來源應屬可行","還款來源應屬可行","應屬可行",
    "其他擔保範圍約定","取得執行名義之費用","保全抵押物之費用",
    "因債務不履行而發生之損害賠償","債務不履行而發生之損害賠償",
    "本電子謄本係依電子簽章法規定產製","電子簽章法","一密文件",
    "若經列印成紙本已為解密之明文資料","解密之明文資料","僅供閱覽",
    "本謄本列印完畢","謄本列印完畢"];
  for(const ph of phrases){
    let i=0;while((i=t.indexOf(ph,i))!==-1){t=blank(t,i,i+ph.length);i+=ph.length;}
  }
  const res=[/(還款來源|償債能力|財務結構|營運狀況|獲利能力)[^，。；\n]{0,8}?(應屬|尚屬|屬)(可行|健全|良好|穩定|正常)/g,
    /本電子謄本[^。\n]*。/g,/若經列印[^。\n]*。/g,
    // law names and 計入…限額 are standard wording, never a company
    /計入[^，。；\n]{0,16}?限額/g,
    /(?:銀行法|公司法|民法|刑法|行政法|稅法|所得稅法|營業稅法|土地法|農會法|合作社法|票據法|保險法|證券交易法|農業金融法|金融控股公司法|勞動基準法|個人資料保護法|消費者保護法|強制執行法|民事訴訟法|刑事訴訟法|行政程序法|行政訴訟法|破產法|信託法|租賃住宅市場發展及管理條例|農業發展條例|平均地權條例)(?=\d|第|條|規定|施行|修正|及|與|、|，|。|；|：|\s|$)/g];
  for(const re of res){let mm;while((mm=re.exec(t)))t=blank(t,mm.index,mm.index+mm[0].length);}
}
let m;
// 身分證字號：允許空格/連字號，checksum 驗證；OCR 的 O 當 0 僅限有上下文時
const idRe=/[A-Za-z]\s?[-]?[12](?:[ \-]?\d){8}/g;
while((m=idRe.exec(t))){
const norm=m[0].replace(/[\s-]/g,"").toUpperCase();
const ctx=t.slice(Math.max(0,m.index-14),m.index);
if(validTwId(norm)||/身分證|身份證|證號/.test(ctx))add("身分證",norm,m.index,m.index+m[0].length);
}
const idOcrRe=/(?:身分證字號|身份證字號|身分證|身份證|證號)[:：\s]*([A-Za-z][12][0-9O]{8})/g;
while((m=idOcrRe.exec(t))){
const norm=m[1].toUpperCase().replace(/O/g,"0");
if(validTwId(norm))add("身分證",norm,m.index,m.index+m[0].length);
}
// Email
const emRe=/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
while((m=emRe.exec(t)))add("Email",m[0],m.index,m.index+m[0].length);
// 電話（手機/市話/傳真，容忍空格與連字號；日期、金額不誤抓）
const mobRe=/(?<!\d)09\d{2}[-\s]?\d{3}[-\s]?\d{3}(?!\d)/g;
while((m=mobRe.exec(t)))add("電話",m[0],m.index,m.index+m[0].length);
const telRe=/(?<!\d)(?:\(0\d{1,2}\)\s?|0\d{1,2}[- ])\d{3,4}[- ]\d{4}(?!\d)/g;
while((m=telRe.exec(t)))add("電話",m[0],m.index,m.index+m[0].length);
const telCtxRe=/(?:聯絡電話|行動電話|手機號碼|手機|電話|傳真|FAX|Fax|fax)[:：\s]*((?:\(0\d{1,2}\)\s?|0\d{1,2}[- ]?)?\d{3,4}[- ]?\d{4}(?:\s*分機\s*\d{1,6})?|09\d{2}[-\s]?\d{3}[-\s]?\d{3})/g;
while((m=telCtxRe.exec(t))){
const digits=m[1].replace(/\D/g,"");
if(digits.length>=8&&digits.length<=16)add("電話",m[1].trim(),m.index,m.index+m[0].length);
}
// 帳號/案件編號/授信戶號（標籤錨定優先；長數字排除電話/身分證片段，後面以 span 重疊過濾）
const accCtx=/(?:案件編號|授信戶編號|授信戶號|保證帳號|原保證帳號|貸款帳號|放款帳號|存款帳號|匯款帳號|銀行帳號|轉帳帳號|收款帳號|借據號碼|契約編號|申請編號|客戶編號|帳號|帳戶|戶號|案號)[:：\s]*([A-Za-z0-9](?:[ \-]?[A-Za-z0-9]){4,24})/g;
while((m=accCtx.exec(t))){
const v=m[1].replace(/\s+/g,"").replace(/-+$/,"");
if(v.length>=5&&/\d/.test(v)&&!/^(19|20)\d{2}[-/]\d{1,2}/.test(v))add("帳號",v,m.index,m.index+m[0].length);
}
// 案件編號型：2 個英文字母 + 8 位以上數字（無標籤時）
const caseRe=/(?<![A-Za-z0-9])[A-Z]{2}\d{8,14}(?!\d)/g;
while((m=caseRe.exec(t)))add("帳號",m[0],m.index,m.index+m[0].length);
// 裸長數字帳號（11-16 位；手機 10 位、金額有逗號、日期有斜線，都不會進來）
const bareAccRe=/(?<!\d)\d{11,16}(?!\d)/g;
while((m=bareAccRe.exec(t)))add("帳號",m[0],m.index,m.index+m[0].length);
// 出生年次
const birthYearRe=/(?:出生年次|出生年|年次)[:：\s]*(\d{2,3}\s*年次?)/g;
while((m=birthYearRe.exec(t))){const v=m[1].replace(/\s+/g,"");add("生日",v.includes("年次")?v:v+"次",m.index,m.index+m[0].length);}
const birthYearBareRe=/(?<!\d)(\d{2,3}年次)(?!\d)/g;
while((m=birthYearBareRe.exec(t)))add("生日",m[1],m.index,m.index+m[0].length);
const cardRe=/(?<!\d)\d{4}[-]\d{4}[-]\d{4}[-]\d{4}(?!\d)/g;
while((m=cardRe.exec(t)))add("帳號",m[0],m.index,m.index+m[0].length);
const longRe=/(?<!\d)\d{3,4}-\d{3,6}-\d{3,6}(?!\d)/g;
while((m=longRe.exec(t))){
const digits=m[0].replace(/\D/g,"");
if(digits.length>=10&&digits.length<=16&&!/^09/.test(digits))add("帳號",m[0],m.index,m.index+m[0].length);
}
// 統一編號（需上下文）
const taxRe=/(?:統\s*一\s*編\s*號|統\s*編)[:：\s]*(\d(?:[ \-]?\d){7})(?!\d)/g;
while((m=taxRe.exec(t)))add("其他",m[1].replace(/[\s-]/g,""),m.index,m.index+m[0].length);
// 統一編號 checksum（標籤與號碼被欄位隔開時，靠檢核碼辨認）
const ubnOk=v=>{const w=[1,2,1,2,1,2,4,1];let sum=0;
  for(let i=0;i<8;i++){const p=(+v[i])*w[i];sum+=Math.floor(p/10)+(p%10);}
  return sum%10===0||(v[6]==="7"&&(sum+1)%10===0);};
const ubnRe=/(?<!\d)\d{8}(?!\d)/g;
while((m=ubnRe.exec(t))){
  if(!ubnOk(m[0]))continue;
  const ctx=t.slice(Math.max(0,m.index-24),m.index)+t.slice(m.index+8,m.index+20);
  if(/編\s*號|統\s*編|帳\s*號|證\s*號/.test(ctx))add("其他",m[0],m.index,m.index+8);
}
// 證書字號 / 會員證書字號 / 證號
const certRe=/(?:會\s*員\s*證\s*書\s*字\s*號|證\s*書\s*字\s*號|證\s*書\s*編\s*號|會\s*員\s*編\s*號|證\s*號)[:：\s]*([一-龥]{0,8}字\s*第\s*\d+\s*號|\d{3,})/g;
while((m=certRe.exec(t)))add("其他",m[1].replace(/\s+/g,""),m.index,m.index+m[0].length);
// 地址：縣市+區鄉鎮市+路街巷弄+號（容忍 OCR 空格）
const cities="台北市|臺北市|新北市|桃園市|台中市|臺中市|台南市|臺南市|高雄市|基隆市|新竹市|嘉義市|新竹縣|苗栗縣|彰化縣|南投縣|雲林縣|嘉義縣|屏東縣|宜蘭縣|花蓮縣|台東縣|臺東縣|澎湖縣|金門縣|連江縣";
const H="[一-龥]\\s*";
const addrRe=new RegExp("(?:\\d{3,6}\\s*)?(?:"+cities+")\\s*(?:"+H+"){1,3}(?:區|鄉|鎮|市)\\s*(?:(?:"+H+"){1,3}(?:村|里)\\s*)?(?:\\d+\\s*鄰\\s*)?(?:(?:"+H+"){1,6}(?:路|街|大道)\\s*)?(?:[0-9一二三四五六七八九十]+\\s*段\\s*)?(?:\\d+\\s*巷\\s*)?(?:\\d+\\s*弄\\s*)?(?:(?:"+H+"){1,4})?\\d+(?:\\s*[-－]\\s*\\d+)?\\s*號(?:\\s*之\\s*\\d+)?(?:\\s*\\d+\\s*樓)?(?:\\s*之\\s*\\d+)?(?:\\s*\\d+\\s*室)?","g");
while((m=addrRe.exec(t))){
const v=m[0].replace(/\s+/g,"");
if(v.length>=8&&v.length<=40)add("地址",v,m.index,m.index+m[0].length);
}
  // 縣市開頭的地址一律遮：雲林縣斗南鎮中山路（無號碼、無標籤也算）；
  // 但高雄市茄定區農會這類機構名交給公司類別，不重複遮。
  const addrRe2=new RegExp("(?:\\d{3,6}\\s*)?(?:"+cities+")\\s*(?:"+H+"){1,3}(?:區|鄉|鎮|市)(?:\\s*(?:"+H+"){1,3}(?:村|里))?(?:\\s*\\d+\\s*鄰)?(?:\\s*(?:"+H+"){1,6}(?:路|街|大道))?(?:\\s*[0-9一二三四五六七八九十]+\\s*段)?(?:\\s*\\d+\\s*巷)?(?:\\s*\\d+\\s*弄)?(?:\\s*\\d+(?:\\s*[-－]\\s*\\d+)?\\s*號(?:\\s*之\\s*\\d+)?)?(?:\\s*\\d+\\s*樓)?(?:\\s*之\\s*\\d+)?(?:\\s*\\d+\\s*室)?","g");
  while((m=addrRe2.exec(t))){
    const v=m[0].replace(/\s+/g,"");
    const rest=t.slice(m.index+m[0].length);
    if(/^(農會|銀行|公司|牧場|農場|畜牧場|基金會|合作社|企業社|商行|事務所|協會|漁會|政府|公所|學校|醫院)/.test(rest))continue;
    if(v.length>=6&&v.length<=40&&!/[A-Za-z]/.test(v))add("地址",v,m.index,m.index+m[0].length);
  }
// 地址標籤（戶籍地址/通訊地址…）後整段地址；長標籤先比對，避免「址」混進值
const addrCtx=/(?:戶籍地址|通訊地址|現住地址|居住地址|聯絡地址|營業地址|公司地址|登記地址|地址|住址|戶籍地|通訊處|所在地|門牌號碼)[:：\s]*([^\n，。；;]{4,44})/g;
const addrFromLabel=(raw)=>{
  let v=String(raw||"").replace(/\s+/g,"").replace(/^(為|是|係|在|於|：|:)+/,"");
  v=v.split(/(出生年次|出生|電話|手機|傳真|學歷|經歷背景|經歷|職業|身分證|身份證|統一編號|統編|年收入|戶籍地址|通訊地址)/)[0];
  const cityM=v.match(new RegExp("^(?:\\d{3,6})?(?:"+cities+")"));
  if(!cityM){
    const idx=v.search(new RegExp("(?:"+cities+")"));
    if(idx>0&&idx<=4)v=v.slice(idx);else return null;
  }
  const endM=v.match(/^.*?(?:地號|號(?:之\d+)?(?:\d+樓)?(?:之\d+)?(?:\d+室)?)/);
  if(endM)v=endM[0];
  if(v.length>=6&&v.length<=44&&/(鄉|鎮|區|路|街|村|里|鄰|號|段|地號)/.test(v)
    &&!/(資本|成本|費用|支出|管理|貸款|授信|金額|同上|同戶籍)/.test(v))return v;
  return null;
};
while((m=addrCtx.exec(t))){
const v=addrFromLabel(m[1]);
if(v)add("地址",v,m.index,m.index+m[0].length);
}
// 土地地號（可識別位置，歸地址）：斗南鎮重光段899、900地號
const landRe=new RegExp("((?:(?:"+cities+")\\s*)?(?:(?:"+H+"){1,3}(?:鄉|鎮|市|區)\\s*)?(?:"+H+"){1,4}段\\s*[\\d、，,及和\\s]{1,24}地號)","g");
while((m=landRe.exec(t))){
let v=m[1].replace(/\s+/g,"").replace(/^(土地|坐落|位於|在|於|另有|還有|有|及|和)+/,"");
if(v.length>=6&&v.length<=36&&!/^(授信|貸款|資本|成本)/.test(v))add("地址",v,m.index,m.index+m[0].length);
}
// 段/小段/地號單獨出現（無縣市）：月眉小段134、305、306
const landSegRe=/([\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]{1,6}小段\s*\d+(?:\s*[-－]\s*\d+)?(?:\s*[、，,及和]\s*\d+(?:\s*[-－]\s*\d+)?)*(?:\s*地號)?)/g;
while((m=landSegRe.exec(t))){
let v=m[1].replace(/\s+/g,"").replace(/^(土地|坐落|位於|在|於|另有|還有|有|及|和)+/,"");
if(v.length>=6&&v.length<=36&&!/^(授信|貸款|資本|成本|階段|時段)/.test(v))add("地址",v,m.index,m.index+m[0].length);
}
const landNoRe=/地號[:：\s]*(\d+(?:\s*[-－]\s*\d+)?)/g;
while((m=landNoRe.exec(t)))add("地址","地號"+m[1].replace(/\s+/g,""),m.index,m.index+m[0].length);
// 生日
const dobRe=/(?:出生日期|出生年月日|生日|出生)[:：\s]*((?:民國)?\s*\d{2,4}\s*[年\/\-.]\s*\d{1,2}\s*[月\/\-.]\s*\d{1,2}\s*日?)/g;
while((m=dobRe.exec(t)))add("生日",m[1].trim(),m.index,m.index+m[0].length);
// 公司 / 機構（農會、牧場、銀行等後綴；本公司/該農會等泛稱不遮）
const compCtx=/(?:公司名稱|公司名|廠商名稱|機構名稱|名稱)[:：\s]*([^\n，。；;]{2,48}?(?:股份有限公司|有限公司|機械廠|畜牧場|基金會|合作社|企業社|事務所|工作室|農會|牧場|農場|銀行|商行|協會|漁會|工廠|行號|診所|醫院|學校|公司|廠|行|社|店|場))/g;
while((m=compCtx.exec(t))){
const v=cleanOrg(m[1].replace(/\s+/g,""));
if(isValidOrg(v))add("公司",v,m.index,m.index+m[0].length);
}
// 銀行分行名稱整串遮（○○銀行○○分行）；分行說明/分行協理等泛稱標題不遮
const branchRe=/([\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]{2,16}?(?:銀行|合作金庫|農業金庫|信用合作社|金庫|農會|漁會)[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]{1,4}分行)/g;
while((m=branchRe.exec(t))){
const v=cleanOrg(m[1]);
if(isValidOrg(v)&&!/^(分行說明|分行協理)/.test(v))add("公司",v,m.index,m.index+m[0].length);
}
const branchRe2=/([\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]{2,8}分行)/g;
while((m=branchRe2.exec(t))){
const v=cleanOrg(m[1]);
const rest=t.slice(m.index+m[0].length);
if(/^(說明|協理|經理|主任)/.test(rest))continue;
if(isValidOrg(v))add("公司",v,m.index,m.index+m[0].length);
}
const orgRe=/([\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]{2,30}?(?:股份有限公司|有限公司|機械廠|畜牧場|基金會|合作社|企業社|事務所|工作室|信用合作社|合作金庫|分行|分社|農會|牧場|農場|銀行|商行|協會|漁會|信用部|工廠|行號|診所|醫院|學校|公司|廠|行|社|店|場))/g;
const ORG_FOLLOW_BLACK=/^(房|商|區|團|會|面|員|地|所|銷|程|為|政|業|情|行|長|主任|經理)/;
while((m=orgRe.exec(t))){
const rest=t.slice(m.index+m[0].length);
const singleSuffix=/(廠|行|社|店|場)$/.test(m[1])&&!/(機械廠|工廠|商行|銀行|合作社|企業社|牧場|農場|畜牧場)$/.test(m[1]);
if(singleSuffix&&ORG_FOLLOW_BLACK.test(rest)){orgRe.lastIndex=m.index+1;continue;}
if(/(分行|分社)$/.test(m[1])&&/^(說明|協理|經理|主任)/.test(rest)){orgRe.lastIndex=m.index+1;continue;}
const v=cleanOrg(m[1]);
if(isValidOrg(v))add("公司",v,m.index,m.index+m[0].length);
else if(singleSuffix)orgRe.lastIndex=m.index+1;
}
// 公司簡寫 XXX(股)公司 / XXX(有)公司（含「」引號與清單列舉）
const abbrRe=/([\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]{2,20}[（(](?:股|有)[）)]公司)/g;
while((m=abbrRe.exec(t))){
const v=cleanOrg(m[1]);
if(isValidOrg(v))add("公司",v,m.index,m.index+m[0].length);
}
// 公司名被欄位/換行截斷：…股份有 / …股份有限 / …有限公（存摺備註欄）
const truncRe=/([\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]{2,20}?(?:股份有限|股份有|有限公))(?![\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF])/g;
while((m=truncRe.exec(t))){
const v=cleanOrg(m[1]);
const pre=v.replace(/(股份有限|股份有|有限公)$/,"");
if(v.length>=7&&pre.length>=3&&!/(持有|擁有|買入|賣出|轉讓|申購|認購)/.test(pre)&&isValidOrg(v))
add("公司",v,m.index,m.index+m[0].length);
}
// 人名：強上下文標籤 + 姓氏驗證（借款人申貸擴大… 申非姓氏，直接排除）
const labelRe=/(配偶兼連帶保證人兼擔保物提供人|連帶保證人兼擔保物提供人|借款人兼擔保物提供人|保證人兼擔保物提供人|配偶兼連帶保證人|擔保物提供人|匯入匯款|匯出匯款|匯款人|付款人|繳款人|轉帳人|存入人|連帶保證人|連帶債務人|共同借款人|主債務人|從債務人|連保人|借戶|第參人|第三人|借款人|申請人|申貸人|保證人|債務人|抵押人|設定義務人|義務人|授信戶|存款戶|戶主|姓名|負責人|實際負責人|代表人|聯絡人|承辦人|立約人|立書人|甲方|乙方|丙方|法定代理人|監護人|配偶|戶名|存款人|收款人|寄件人|收件人|委託人|受託人|出租人|承租人|買方|賣方|簽名人|簽名)/g;
while((m=labelRe.exec(t))){
let pos=m.index+m[0].length;
const skip=t.slice(pos).match(/^[:：\s]*(?:為|是)?[:：\s]*/);
if(skip)pos+=skip[0].length;
const cand=nameCandidateAt(t,pos);
if(cand)add("人名",cand.value,cand.start,cand.end);
}
// 人名+關係括號：吳○○（子女）、周○○（女）、吳○○（親弟）
const REL_PAREN="女|男|子女|親弟|親妹|親兄|親姐|配偶|兒子|女兒|父親|母親|兄弟|姐妹|長子|次子|長女|次女|弟弟|妹妹|哥哥|姐姐|太太|夫人|岳父|岳母|公公|婆婆|媳婦|女婿|本人";
const relParenRe=new RegExp("([\\u3400-\\u4DBF\\u4E00-\\u9FFF\\uF900-\\uFAFF]{2,4})[（(](?:"+REL_PAREN+")[）)]","g");
while((m=relParenRe.exec(t))){
for(let len=Math.min(4,m[1].length);len>=2;len--){
const v=m[1].slice(m[1].length-len);
if(isValidName(v)){add("人名",v,m.index+m[1].length-len,m.index+m[1].length);break;}
}
}
// X先生/小姐/女士（姓氏驗證）
const honRe=/([一-龥]{2,4})(先生|小姐|女士)/g;
while((m=honRe.exec(t))){
for(let len=Math.min(4,m[1].length);len>=2;len--){
const v=m[1].slice(m[1].length-len);
if(isValidName(v)){add("人名",v,m.index+m[1].length-len,m.index+m[1].length);break;}
}
}
// 陪訪/訪談/承辦等敘述標籤 + 姓名（可連續多位，以、及和分隔）
const narrLabelRe=/(陪訪人員|訪談對象|陪同人員|出席人員|列席人員|承辦人員|經辦人員|核稿人員|審核人員|覆核人員|查核人員|訪查人員|調查人員|承辦人|經辦人|核稿人|審核人|覆核人|簽核人|製表人|填表人)/g;
while((m=narrLabelRe.exec(t))){
let pos=m.index+m[0].length;
const skip=t.slice(pos).match(/^[:：\s]*(?:為|是|有)?[:：\s]*/);
if(skip)pos+=skip[0].length;
for(let n=0;n<4;n++){
const cand=nameCandidateAt(t,pos);
if(!cand)break;
add("人名",cand.value,cand.start,cand.end);
const sep=t.slice(cand.end).match(/^[\s]*[、，,及和][\s]*/);
if(!sep)break;
pos=cand.end+sep[0].length;
}
}
// 姓+職稱+名（敘述文：貸款機構X襄理YY、信用部Y主任ZZ）
for(const title of TITLES){
let idx=0;
while((idx=t.indexOf(title,idx))!==-1){
const hit=titleNameAt(t,idx,title);
if(hit)add("人名",hit.value,hit.start,hit.end);
idx+=title.length;
}
}
// 表格標題列（OCR/PDF 平面文字）：標題列含姓名+統一編號時，
// 後續列中緊鄰統編/身分證號碼前的 2-4 字視為姓名欄儲存格
{
const rawLines=t.split(/\n/).map(x=>x.trim());
for(let hi=0;hi<rawLines.length;hi++){
if(tableHeaderKind(rawLines[hi])!=="name")continue;
const block=[];
for(let j=hi;j<Math.min(rawLines.length,hi+12);j++){
const c=rawLines[j].replace(/[\s　]/g,"");
if(!c||c.length>8)break;
if(!(tableHeaderKind(c)||/^(與借戶關係|關係|電話|地址|身分證字號|出生日期|職業|職稱|備註|金額|日期)$/.test(c)))break;
block.push(c);
}
const kinds=block.map(tableHeaderKind);
if(block.length<3||!kinds.some(k=>k==="tax"||k==="id"))continue;
let pos=hi+block.length;
{let bestScore=-1,bestPos=pos;
for(const shift of [0,1,2]){
const chunk=rawLines.slice(pos+shift,pos+shift+block.length);
let score=0;
chunk.forEach((cell,ci)=>{const kind=kinds[ci];const v=(cell||"").replace(/[\s　]/g,"");
if(kind==="name"&&isTableNameCell(v))score+=2;
if((kind==="tax"&&/^\d{8}$/.test(v))||(kind==="id"&&/^[A-Za-z][12]\d{8}$/.test(v)))score+=3;});
if(score>bestScore){bestScore=score;bestPos=pos+shift;}
}
pos=bestPos;}
for(let r=0;r<60&&pos+block.length<=rawLines.length;r++,pos+=block.length){
const chunk=rawLines.slice(pos,pos+block.length);
if(chunk.every(c=>!c))break;
if(chunk.some(c=>c.length>40))break;
let any=false;
chunk.forEach((cell,ci)=>{
const kind=kinds[ci];if(!kind||!cell)return;
const v=cell.replace(/[\s　]/g,"");
if(kind==="name"&&isTableNameCell(v)){add("人名",v);any=true;}
else if(kind==="tax"&&/^\d{8}$/.test(v)){add("其他",v);any=true;}
else if(kind==="id"&&/^[A-Za-z][12]\d{8}$/.test(v)){add("身分證",v.toUpperCase());any=true;}
});
if(!any&&r>2)break;
}
hi=pos-1;
}
const lines=t.split(/\n/);
let inTable=false,left=0;
for(const line of lines){
const norm=line.replace(/[\s　]/g,"");
if(norm.includes("姓名")&&(norm.includes("統一編號")||norm.includes("統編")||norm.includes("與借戶關係"))){inTable=true;left=40;continue;}
if(!inTable||left--<=0)continue;
if(!norm){inTable=false;continue;}
const tokens=line.trim().split(/[\s　]+/).filter(Boolean);
for(let i=1;i<tokens.length;i++){
if(/^(\d{8}|[A-Za-z][12]\d{8})$/.test(tokens[i].replace(/-/g,""))&&isTableNameCell(tokens[i-1]))
add("人名",tokens[i-1].replace(/[\s　]/g,""));
}
}
}
// OCR 常把每個字都加空格（借 款 人 王 小 明、雲 林 縣…）：去空格再偵測一輪人名/地址/機構
const t2=t.replace(/[ \t　]+/g,"");
if(t2!==t){
const add2=(cat,value)=>{
for(const it of found.values())if(it.cat===cat&&it.value.includes(value)&&it.value.length>value.length)return;
add(cat,value);
};
const labelRe2=new RegExp(labelRe.source,"g");
while((m=labelRe2.exec(t2))){
let pos=m.index+m[0].length;
const skip=t2.slice(pos).match(/^[:：]*(?:為|是)?[:：]*/);
if(skip)pos+=skip[0].length;
const cand=nameCandidateAt(t2,pos);
if(cand)add2("人名",cand.value);
}
const honRe2=new RegExp(honRe.source,"g");
while((m=honRe2.exec(t2))){
for(let len=Math.min(4,m[1].length);len>=2;len--){
const v=m[1].slice(m[1].length-len);
if(isValidName(v)){add2("人名",v);break;}
}
}
for(const re of [addrRe,addrRe2,landRe]){
const re2=new RegExp(re.source,"g");
while((m=re2.exec(t2))){
const v=(m[1]||m[0]).replace(/\s+/g,"").replace(/^(土地|坐落|位於|在|於)+/,"");
const rest=t2.slice(m.index+m[0].length);
if(/^(農會|銀行|公司|牧場|農場|畜牧場|基金會|合作社|企業社|商行|事務所|協會|漁會|政府|公所|學校|醫院)/.test(rest)&&re===addrRe2)continue;
if(v.length>=6&&v.length<=40&&!/[A-Za-z]/.test(v))add2("地址",v);
}
}
for(const re of [taxRe,certRe,accCtx]){
const re2=new RegExp(re.source,"g");
while((m=re2.exec(t2)))add2(re===accCtx?"帳號":"其他",re===accCtx?(m[1]||""):(m[1]||"").replace(/[\s-]/g,""));
}
const orgRe2=new RegExp(orgRe.source,"g");
while((m=orgRe2.exec(t2))){
const v=cleanOrg(m[1]);
if(isValidOrg(v))add2("公司",v);
}
{const abbrRe2=new RegExp(abbrRe.source,"g");
while((m=abbrRe2.exec(t2))){const v=cleanOrg(m[1]);if(isValidOrg(v))add2("公司",v);}
const truncRe2=new RegExp(truncRe.source,"g");
while((m=truncRe2.exec(t2))){const v=cleanOrg(m[1]);
const pre=v.replace(/(股份有限|股份有|有限公)$/,"");
if(v.length>=7&&pre.length>=3&&isValidOrg(v))add2("公司",v);}}
for(const title of TITLES){
let idx=0;
while((idx=t2.indexOf(title,idx))!==-1){
const hit=titleNameAt(t2,idx,title);
if(hit)add2("人名",hit.value);
idx+=title.length;
}
}
// 新規則也要跑去空格版（標籤被 OCR 拆字時）
{const rel2=new RegExp(relParenRe.source,"g");
while((m=rel2.exec(t2))){
for(let len=Math.min(4,m[1].length);len>=2;len--){
const v=m[1].slice(m[1].length-len);
if(isValidName(v)){add2("人名",v);break;}
}}}
{const ac2=new RegExp(addrCtx.source,"g");
while((m=ac2.exec(t2))){const v=addrFromLabel(m[1]);if(v)add2("地址",v);}}
{const br2=new RegExp(branchRe.source,"g");
while((m=br2.exec(t2))){const v=cleanOrg(m[1]);if(isValidOrg(v))add2("公司",v);}
const br22=new RegExp(branchRe2.source,"g");
while((m=br22.exec(t2))){const v=cleanOrg(m[1]);
if(/^(說明|協理|經理|主任)/.test(t2.slice(m.index+m[0].length)))continue;
if(isValidOrg(v))add2("公司",v);}}
{const ls2=new RegExp(landSegRe.source,"g");
while((m=ls2.exec(t2))){let v=m[1].replace(/^(土地|坐落|位於|在|於|另有|還有|有|及|和)+/,"");
if(v.length>=6&&v.length<=36)add2("地址",v);}}
{const by2=new RegExp(birthYearRe.source,"g");
while((m=by2.exec(t2))){const v=m[1].replace(/\s+/g,"");add2("生日",v.includes("年次")?v:v+"次");}}
{const tc2=new RegExp(telCtxRe.source,"g");
while((m=tc2.exec(t2))){const digits=m[1].replace(/\D/g,"");
if(digits.length>=8&&digits.length<=16)add2("電話",m[1].trim());}}
}
// 掃描 OCR 把標籤/值拆到不同行、不同區塊（窄欄標籤換行、值跨行、
// 出生年次被拆成「052年/次」）：全空白（含換行）移除再偵測一輪。
// 欄位式閱讀順序（值欄先出、標籤欄後出）文字層救不了，靠幾何配對。
{
const t3=t.replace(/\s+/g,"");
const add3=(cat,value)=>{
for(const it of found.values())if(it.cat===cat&&it.value.includes(value)&&it.value.length>value.length)return;
add(cat,value);
};
// 徵取X、Y以個人身分參與連帶保證（敘述句型）
const zhengRe=/徵取([^，。；：]{2,40}?)以個人身分/g;
while((m=zhengRe.exec(t3))){
for(const part of m[1].split(/[、，,及和]/)){
const cand=nameCandidateAt(part,0);
if(cand&&cand.start===0)add3("人名",cand.value);
else if(isTableNameCell(part))add3("人名",part);
}
}
// 人名+（女/（男，右括號被 OCR 吃掉也算（女子/男生/性別不算）
const relOpenRe=/([\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]{2,4})[（(](女|男)(?![子生性])/g;
while((m=relOpenRe.exec(t3))){
for(let len=Math.min(4,m[1].length);len>=2;len--){
const v=m[1].slice(m[1].length-len);
if(isValidName(v)){add3("人名",v);break;}
}
}
// 標籤與值被換行拆開：標籤後直接接值（長標籤優先，labelRe 已排序）
const labelRe3=new RegExp(labelRe.source,"g");
while((m=labelRe3.exec(t3))){
let pos=m.index+m[0].length;
const skip=t3.slice(pos).match(/^[:：]*(?:為|是)?[:：]*/);
if(skip)pos+=skip[0].length;
const cand=nameCandidateAt(t3,pos);
if(cand)add3("人名",cand.value);
}
// 出生年次被拆行：052年/次 在 t3 連回來；114年度不進來
const byBare3=/(?<!\d)(\d{2,3}年次)(?!數)/g;
while((m=byBare3.exec(t3)))add3("生日",m[1]);
// 地址標籤與值跨行
const addrCtx3=/(?:戶籍地址|通訊地址|現住地址|居住地址|聯絡地址|營業地址|公司地址|登記地址|地址|住址|戶籍地|通訊處|所在地|門牌號碼)[:：]*([^，。；;]{4,44})/g;
while((m=addrCtx3.exec(t3))){const v=addrFromLabel(m[1]);if(v)add3("地址",v);}
for(const re of [addrRe,addrRe2,landRe,landSegRe]){
const re3=new RegExp(re.source,"g");
while((m=re3.exec(t3))){
const v=(m[1]||m[0]).replace(/\s+/g,"").replace(/^(土地|坐落|位於|在|於|另有|還有|有|及|和)+/,"");
const rest=t3.slice(m.index+m[0].length);
if(re===addrRe2&&/^(農會|銀行|公司|牧場|農場|畜牧場|基金會|合作社|企業社|商行|事務所|協會|漁會|政府|公所|學校|醫院)/.test(rest))continue;
if(v.length>=6&&v.length<=40&&!/[A-Za-z]/.test(v)&&!/^(授信|貸款|資本|成本|階段|時段)/.test(v))add3("地址",v);
}
}
}
let arr=[...found.values()];
// 同一字串多類別：只留優先類別（人名最低）
const PRIORITY={"身分證":0,"電話":1,"Email":2,"地址":3,"公司":4,"帳號":5,"生日":6,"其他":7,"人名":8};
const byValue=new Map();
for(const it of arr){
const prev=byValue.get(it.value);
if(!prev||PRIORITY[it.cat]<PRIORITY[prev.cat])byValue.set(it.value,it);
}
arr=[...byValue.values()];
const overlaps=(a,b)=>a.spans.some(s=>b.spans.some(o=>s[0]<o[1]&&o[0]<s[1]));
const allOverlap=(a,b)=>a.spans.length>0&&a.spans.every(s=>b.spans.some(o=>s[0]<o[1]&&o[0]<s[1]));
const containedInLongerSameCat=a=>a.spans.length>0&&a.spans.every(sp=>arr.some(b=>b!==a&&b.cat===a.cat&&b.value.length>a.value.length&&b.value.includes(a.value)&&b.spans.some(o=>sp[0]<o[1]&&o[0]<sp[1])));
arr=arr.filter(a=>{
for(const b of arr){
if(a===b)continue;
// 人名若所有出現位置都落在其他類別（地址/公司等）裡面，丟掉
if(a.cat==="人名"&&b.cat!=="人名"&&(allOverlap(a,b)||b.value.includes(a.value)))return false;
// 帳號/統編若只是身分證/電話的片段，丟掉
if((a.cat==="帳號"||a.cat==="其他")&&(b.cat==="身分證"||b.cat==="電話")&&allOverlap(a,b))return false;
// 被更長的同類別值完全包含的片段丟掉（地址片段等）
if(containedInLongerSameCat(a))return false;
}
return true;
});
arr.sort((a,b)=>CAT_ORDER[a.cat]-CAT_ORDER[b.cat]||b.value.length-a.value.length);
return arr.map(({cat,value})=>({cat,value}));
}


/* ===== 疑似人名候選（不確定，給使用者勾選；未勾不遮）===== */
const GIVEN_CHARS="小大文明志豪傑偉強國華榮昌建軍平安全康健康樂幸福美玲珍珠玉金銀銅鐵鋼峰山水海洋江河湖林森木樹花草葉蘭梅竹菊松柏桂桃李杏梨芬芳英秀娟婷怡君玲珊瑋琪瑜璇璐瑩瑤瑾瑜瑞祥吉祥慶喜春夏秋冬清青晴靜文武斌德忠孝仁義禮智信誠賢良淑惠慧敏捷聰明睿哲源哲源昌隆盛興旺發達進步升騰飛翔宇宇宙宙宏弘毅剛柔順和合一心志向遠高大上正中天日月星辰光輝耀祖宗家家庭庭園圓滿意如意吉祥安寧靜謐祥和樂天真純潔白雪冰霜露雨雲風雷電虹霞霧煙波浪潮汐泉溪流瀑布島嶼岸邊港灣船帆航行旅途歸來去留守護望懷念思鄉愁緒情愛戀婚嫁娶生育養育教育學習讀書寫字畫畫歌唱舞蹈音樂琴棋書畫詩詞歌賦文章學問知識智慧聰慧敏捷靈巧妙手回春妙藥良方治癒健康長壽百歲千秋萬代永恆不朽傳承繼往開來創新發展進步繁榮昌盛富強民主文明和諧自由平等公正法治愛國敬業誠信友善";
const CAND_FOLLOW=/^(協助|處理|表示|說明|指出|認為|陪同|出席|列席|主持|報告|發言|致詞|介紹|負責|辦理|簽名|蓋章|同意|確認|提供|經營|種植|養殖|擔任|任職|服務|工作|居住|現居|戶籍|出生|學歷|經歷|職業|電話|地址|身分|身份|統一|帳號|先生|小姐|女士|君|氏|等|及|與|和|、|，|。|；|：|（|\()/;
const CAND_PRECEDE=/(^|[\s，。；：、！？,.!?;:()（）「」『』\n])(?:由|經|與|及|和|向|對|為|是|有|另|其|該|本|請|委|派|邀){0,2}$/;
function nameCandidates(text,excludeValues){
  const exclude=new Set((excludeValues||[]).map(v=>String(v).replace(/\s+/g,"")));
  const t=String(text||"").replace(/[ \t　]+/g,"");
  const counts=new Map();
  const CAND_BLACK=new Set(["高中","高職","專科","大學","國中","國小","碩士","博士","學士","中學","小學","學校","醫院","銀行","公司","工廠","市場","社區","社會","政府","機關","單位","部門","關係","配偶","子女","父母","兄弟","姐妹","營業收入","稅前淨利","攤還本息","審理意見","職業","備註","科目","年度","項目","金額","淨利","營收","折舊","收入","支出","成本","費用","利息","本金","餘額","合計","總計","學歷","經歷","背景","年收入","條件","說明"]);
  const consider=(v,strong)=>{
    if(!v||exclude.has(v)||CAND_BLACK.has(v)||isGenericTerm(v))return;
    if(!isValidName(v))return;
    for(const e of exclude)if(e.length>v.length&&e.includes(v))return;
    const cur=counts.get(v)||{value:v,count:0,strong:false};
    cur.count++;cur.strong=cur.strong||!!strong;counts.set(v,cur);
  };
  // 強線索：獨立一行 / 關係或任意括號前 / 君氏前
  for(const line of String(text||"").split(/\n/)){
    const v=line.trim().replace(/[\s　]/g,"");
    if(v.length>=2&&v.length<=4)consider(v,true);
    // 行首第一格是人名形狀（戶名欄列：| 陳嘉明 | 活期存款）
    const tok=line.trim().split(/[\s　|｜]+/).filter(Boolean)[0]||"";
    const tv=tok.replace(/[（(][^）)]*[）)]?/g,"");
    if(tv.length>=2&&tv.length<=4)consider(tv,true);
  }
  let m;
  const parenRe=/([\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]{2,4})[（(][\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]{1,4}[）)]/g;
  while((m=parenRe.exec(t))){
    for(let len=Math.min(4,m[1].length);len>=2;len--){
      const v=m[1].slice(m[1].length-len);
      if(isValidName(v)){consider(v,true);break;}
    }
  }
  const honorRe=/([\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]{2,4})(君|氏)(?![\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF])/g;
  while((m=honorRe.exec(t))){
    for(let len=Math.min(4,m[1].length);len>=2;len--){
      const v=m[1].slice(m[1].length-len);
      if(isValidName(v)){consider(v,true);break;}
    }
  }
  // 弱線索：姓氏+常見名字字，前面是標點/連接詞，後面是動詞/標點；
  // 名字字不常見但同形狀出現 2 次以上，也進候選（門檻降低，不無聲消失）
  const weakCounts=new Map();
  const hanRe=/[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]+/g;
  while((m=hanRe.exec(t))){
    const seg=m[0],base=m.index;
    for(let i=0;i+2<seg.length;i++){
      const comp=COMPOUND_SURNAMES.some(s=>seg.startsWith(s,i));
      const lens=comp?[4,3]:[3];
      for(const len of lens){
        if(i+len>seg.length)continue;
        const v=seg.slice(i,i+len);
        if(!isValidName(v))continue;
        const given=v.slice(comp?2:1);
        const before=t.slice(Math.max(0,base+i-3),base+i);
        const after=t.slice(base+i+len,base+i+len+4);
        if(!(CAND_PRECEDE.test(before)&&(CAND_FOLLOW.test(after)||after==="")))continue;
        if([...given].every(c=>GIVEN_CHARS.includes(c)))consider(v,false);
        else weakCounts.set(v,(weakCounts.get(v)||0)+1);
      }
    }
  }
  for(const [v,n] of weakCounts)if(n>=2)consider(v,false);
  return [...counts.values()]
    .sort((a,b)=>(b.strong-a.strong)||b.count-a.count||a.value.length-b.value.length)
    .slice(0,50)
    .map(({value,count})=>({cat:"人名",value,count}));
}
/* ===== 幾何配對（掃描 PDF/圖片）：用 OCR words 座標把標籤與值配起來 =====
   掃描表格的 OCR 文字順序常是欄位式（標籤欄整批、值欄整批），
   窄欄標籤還會換行（配偶兼連帶保/證人兼擔保物/提供人），
   純文字標籤錨定全部失效。改用位置：同一橫列標籤左、值右；
   戶名/姓名標題往下整欄是人名。值位出現的人名形狀即使姓氏
   驗證不過（生僻姓/OCR 誤讀），至少進疑似人名候選，不可無聲消失。 */
const GEO_LABELS=[
  ...ROW_NAME_LABELS.map(l=>({label:l,kind:"name"})),
  ...ROW_ADDR_LABELS.map(l=>({label:l,kind:"address"})),
  ...ROW_ACCT_LABELS.map(l=>({label:l,kind:"account"})),
  {label:"出生年次",kind:"birthyear"},{label:"出生年",kind:"birthyear"},
  {label:"聯絡電話",kind:"phone"},{label:"行動電話",kind:"phone"},
  {label:"手機號碼",kind:"phone"},{label:"手機",kind:"phone"},
  {label:"電話",kind:"phone"},{label:"傳真",kind:"phone"},
].sort((a,b)=>b.label.length-a.label.length);
const GEO_STOP_WORDS=["出生年次","出生年","經歷背景","學歷","經歷","年收入","戶籍地址","通訊地址","電話","手機","傳真","身分證","身份證","統一編號","職業","現職","備註","金額","日期","授信期間","申請額度"];
function geoLines(words){
  const ws=(words||[]).filter(w=>w&&w.text&&String(w.text).replace(/\s+/g,""))
    .map(w=>({text:String(w.text).replace(/\s+/g,""),x:+w.x||0,y:+w.y||0,
      w:+w.w||0,h:+w.h||0.02}))
    .sort((a,b)=>(a.y+a.h/2)-(b.y+b.h/2)||a.x-b.x);
  const lines=[];
  for(const w of ws){
    const cy=w.y+w.h/2;
    let line=lines.find(L=>Math.abs(L.cy-cy)<Math.max(0.012,Math.max(L.h,w.h)*0.7));
    if(!line){line={words:[],cy,h:w.h};lines.push(line);}
    line.words.push(w);
    line.cy=line.words.reduce((s,v)=>s+v.y+v.h/2,0)/line.words.length;
    line.h=Math.max(line.h,w.h);
  }
  for(const L of lines){
    L.words.sort((a,b)=>a.x-b.x);
    L.text=L.words.map(w=>w.text).join("");
    L.x0=Math.min(...L.words.map(w=>w.x));
    L.x1=Math.max(...L.words.map(w=>w.x+w.w));
    L.y0=Math.min(...L.words.map(w=>w.y));
    L.y1=Math.max(...L.words.map(w=>w.y+w.h));
  }
  lines.sort((a,b)=>a.cy-b.cy);
  return lines;
}
function geoAddrValue(raw){
  let v=String(raw||"").replace(/\s+/g,"").replace(/^[:：為是係在於]+/,"");
  v=v.split(/(出生年次|出生|電話|手機|傳真|學歷|經歷背景|經歷|職業|身分證|身份證|統一編號|統編|年收入|戶籍地址|通訊地址|利害關係人|查核結果)/)[0];
  const cityM=v.match(/(台北市|臺北市|新北市|桃園市|台中市|臺中市|台南市|臺南市|高雄市|基隆市|新竹市|嘉義市|新竹縣|苗栗縣|彰化縣|南投縣|雲林縣|嘉義縣|屏東縣|宜蘭縣|花蓮縣|台東縣|臺東縣|澎湖縣|金門縣|連江縣)/);
  if(cityM&&cityM.index>0&&cityM.index<=4)v=v.slice(cityM.index);
  const endM=v.match(/^.*?(?:地號|號(?:之\d+)?(?:\d+樓)?(?:之\d+)?(?:\d+室)?)/);
  if(endM)v=endM[0];
  v=v.replace(/－/g,"-");
  if(v.length>=6&&v.length<=44&&/(縣|市)/.test(v)
    &&/(鄉|鎮|區|路|街|村|里|鄰|號|段|地號)/.test(v)
    &&!/(資本|成本|費用|支出|管理|貸款|授信|金額|同上|同戶籍)/.test(v))return v;
  return null;
}
function detectGeometry(pages){
  const items=[],candidates=[];
  const seenI=new Set(),seenC=new Set();
  const pushI=(cat,value)=>{const k=cat+"|"+value;
    if(value&&!seenI.has(k)){seenI.add(k);items.push({cat,value});}};
  const pushC=value=>{if(value&&!seenC.has(value)&&!seenI.has("人名|"+value)){
    seenC.add(value);candidates.push({cat:"人名",value,count:1});}};
  const nameValue=(raw)=>{
    const v=String(raw||"").replace(/^[:：為是]+/,"");
    if(/^(兼|連帶|保證|擔保|提供|條件|說明|背景|學歷|經歷|保|徵)/.test(v))return;
    if(/(徵取|連帶|保證|擔保|提供|兼任|參與)/.test(v.slice(0,4)))return;
    const cand=nameCandidateAt(v,0);
    if(cand&&cand.start===0){pushI("人名",cand.value);return;}
    const bare=v.replace(/[（(][^）)]*[）)]?/g,"").slice(0,4);
    if(isTableNameCell(bare)){pushI("人名",bare);return;}
    // 值位的人名形狀（2-4 漢字、非泛稱）至少進候選
    const m=v.match(/^[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]{2,4}/);
    if(m&&!isGenericTerm(m[0])&&!NAME_BLACK.some(b=>m[0].includes(b))
      &&!TABLE_REL_WORDS.some(w=>m[0]===w||m[0].includes(w))
      &&!GEO_STOP_WORDS.some(w=>m[0].startsWith(w)))pushC(m[0]);
  };
  const applyValue=(kind,raw)=>{
    if(!raw)return;
    if(kind==="name")nameValue(raw);
    else if(kind==="address"){const v=geoAddrValue(raw);if(v)pushI("地址",v);}
    else if(kind==="birthyear"){
      const mm=String(raw).match(/(\d{2,3})\s*年\s*次?/);
      if(mm)pushI("生日",mm[1]+"年次");
    }else if(kind==="account"){
      const v=String(raw).replace(/[^A-Za-z0-9\-]/g,"");
      if(v.length>=5&&v.length<=25&&/\d/.test(v))pushI("帳號",v);
    }else if(kind==="phone"){
      const v=String(raw).match(/\(?0\d[\d\-()]{6,14}\d/);
      if(v&&v[0].replace(/\D/g,"").length>=8)pushI("電話",v[0]);
    }
  };
  for(const page of (pages||[])){
    const lines=geoLines(page&&page.words);
    if(!lines.length)continue;
    // 1) 同一行內標籤→值（OCR 把整列讀成一行時）
    for(const L of lines){
      for(const {label,kind} of GEO_LABELS){
        let idx=0;
        while((idx=L.text.indexOf(label,idx))!==-1){
          // 標籤前一字若是漢字且標籤非長標籤，多半是詞的一部分，跳過短標籤
          if(idx>0&&label.length<=3&&/[\u3400-\u9FFF]/.test(L.text[idx-1])){idx+=label.length;continue;}
          let rest=L.text.slice(idx+label.length);
          // 值到下一個標籤/欄位詞為止
          let cut=rest.length;
          for(const s of GEO_STOP_WORDS){const j=rest.indexOf(s);if(j>0)cut=Math.min(cut,j);}
          for(const g of GEO_LABELS){const j=rest.indexOf(g.label);if(j>0)cut=Math.min(cut,j);}
          rest=rest.slice(0,cut);
          if(rest)applyValue(kind,rest);
          idx+=label.length;
        }
      }
    }
    // 2) 標籤區塊（可跨行換行）→ 同橫列右邊的值
    for(let i=0;i<lines.length;i++){
      for(const {label,kind} of GEO_LABELS){
        // 組裝標籤：只取每行左欄的 words（同行右邊是值欄），
        // 往下同欄續行拼滿窄欄換行的長標籤
        let acc="",j=i,ok=false,labX1=0;
        while(j<lines.length&&j<i+4){
          if(j>i&&Math.abs(lines[j].x0-lines[i].x0)>0.08)break;
          let progressed=false;
          for(const w of lines[j].words){
            if(label.startsWith(acc+w.text)){acc+=w.text;progressed=true;
              labX1=Math.max(labX1,w.x+w.w);
              if(acc===label)break;}
            else break;
          }
          if(!progressed)break;
          j++;
          if(acc===label){ok=true;break;}
        }
        if(!ok)continue;
        const lab={x0:lines[i].x0,x1:labX1,
          y0:lines[i].y0,y1:lines[j-1].y1};
        // 值：標籤橫列帶內、標籤右邊的 words，取最上面一行的值段；
        // 地址可跨兩行接續
        const band=lines.filter(L=>L.cy>=lab.y0-0.012&&L.cy<=lab.y1+0.012);
        let valueText="";
        for(const L of band){
          const right=L.words.filter(w=>w.x>=lab.x1-0.02
            &&!(w.x<lab.x1+0.005&&label.includes(w.text)));
          if(!right.length)continue;
          let seg="";
          for(const w of right){
            if(GEO_LABELS.some(g=>w.text===g.label)&&seg)break;
            if(GEO_STOP_WORDS.some(s=>w.text.startsWith(s))&&seg)break;
            seg+=w.text;
            if(kind!=="address"&&/[（(](女|男)[）)]?$/.test(seg))break;
          }
          if(seg){valueText+=seg;if(kind!=="address")break;
            if(/號|地號/.test(valueText))break;}
        }
        if(valueText)applyValue(kind,valueText);
      }
    }
    // 3) 戶名/姓名欄：標題往下整欄人名
    for(let i=0;i<lines.length;i++){
      const L=lines[i];
      const headWord=L.words.find(w=>/^(戶名|姓名)$/.test(w.text)
        ||/(借戶|保證人|負責人|戶名)姓名$/.test(w.text));
      if(!headWord)continue;
      let misses=0,lastY=L.cy;
      for(let j=i+1;j<lines.length;j++){
        const Ln=lines[j];
        if(Ln.cy-lastY>0.10)break;
        const cell=Ln.words.find(w=>w.x>=headWord.x-0.05&&w.x<=headWord.x+0.12
          &&/[\u3400-\u9FFF]/.test(w.text));
        if(!cell){if(++misses>=2)break;lastY=Ln.cy;continue;}
        // OCR 逐字切分時取行首漢字串
        const run=Ln.text.replace(/^[|｜「『【\[（(\s]+/,"")
          .match(/^[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]+/);
        const v=(run&&run[0].length<=4?run[0]:cell.text)
          .replace(/[（(][^）)]*[）)]?/g,"");
        if(isTableNameCell(v)){pushI("人名",v);misses=0;lastY=Ln.cy;}
        else if(/^[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]{2,4}$/.test(v)
          &&!isGenericTerm(v)&&!NAME_BLACK.some(b=>v.includes(b))
          &&!TABLE_REL_WORDS.some(w=>v===w||v.includes(w))){
          pushC(v);misses=0;lastY=Ln.cy;
        }else{lastY=Ln.cy;if(++misses>=2)break;}
      }
    }
    // 4) 戶名/姓名欄標題被 OCR 誤讀時：同 x 欄位連續 3 列以上
    //    第一格都是人名形狀，整欄視為人名欄（標籤詞不算）
    {
      const LABEL_LIKE=new Set([...ROW_NAME_LABELS,...ROW_ADDR_LABELS,...ROW_ACCT_LABELS,
        "出生年次","年收入","戶名","姓名","備註","職業","科目","年度","項目","金額","營業收入","稅前淨利","攤還本息","審理意見","淨利","營收","折舊","收入","支出","成本","費用","利息","本金","餘額","合計","總計","學歷","經歷","背景","活期存款","定期存款","存款","條件","說明"]);
      const buckets=new Map();
      for(const L of lines){
        const w=L.words.find(wd=>/[\u3400-\u9FFF]/.test(wd.text));if(!w)continue;
        // OCR words 常逐字切分：取行首第一段漢字串
        const run=L.text.replace(/^[|｜「『【\[（(\s]+/,"")
          .match(/^[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF]+/);
        if(!run)continue;
        const v=run[0];
        if(v.length<3||v.length>4||!isTableNameCell(v)||LABEL_LIKE.has(v))continue;
        if(/^(借款|連帶|範例|保證|擔保|提供|配偶|戶籍|通訊|出生|經歷|學歷|授信|申請|批覆|存款|活期|定期)/.test(v))continue;
        if(/(地址|年次|收入|條件|說明|背景|學歷|經歷|存款|金額|日期|期間|額度)$/.test(v))continue;
        const key=Math.round(w.x/0.04);
        if(!buckets.has(key))buckets.set(key,[]);
        buckets.get(key).push(v);
      }
      for(const vals of buckets.values())
        if(vals.length>=3)for(const v of vals)pushI("人名",v);
    }
    // 5) 出生年次被拆成相鄰 words（052 / 年次）：整行拼接找
    for(const L of lines){
      const mm=L.text.match(/(?<!\d)(\d{2,3}年次)(?!\d)/g);
      if(mm)for(const v of mm)pushI("生日",v);
    }
  }
  return {items,candidates:candidates.filter(c=>!seenI.has("人名|"+c.value))};
}

/* ===== OCR 形近字容錯：已偵測人名的形近變體（同姓、只差一字、形近字對）===== */
const SIMILAR_GROUPS=["未末","土士","人入","大太天","日曰","目自","王玉","千干","午牛","申甲由","己已巳","令今","侯候","治冶","川州","豐豊","惠慧","玲鈴","婷亭","峰鋒","宏弘","建健","明朋","清青","晴睛","靜靖","文丈","斌武","強彊","志誌","芬芳","珍真","珠朱","洲州","榮榮","昌昌","春舂","秋秌","華華","國国","龍竜","鳳凰","麟麒","龜亀","壽寿","福禄","祿禄","禧喜","慶庆","祥詳","瑞端","璋章","璇旋","瑩營","瑤遙","瑾謹","瑜愉","琪棋","珊刪","瑋偉","璐路","璞樸","璜黃","璧壁","璽爾","瓊京","瓏龍","瓔嬰","瓚贊"];
const SIMILAR_MAP=new Map();
for(const g of SIMILAR_GROUPS)for(const c of g){
  if(!SIMILAR_MAP.has(c))SIMILAR_MAP.set(c,new Set());
  for(const o of g)if(o!==c)SIMILAR_MAP.get(c).add(o);
}
function fuzzyNameVariants(text,name){
  const v=String(name||"").replace(/\s+/g,"");
  if(v.length<3||v.length>4)return [];
  if(parseTitleName(v))return [];
  const comp=COMPOUND_SURNAMES.some(s=>v.startsWith(s));
  const surnameLen=comp?2:1;
  const t=String(text||"").replace(/\s+/g,"");
  const out=new Set();
  for(let i=0;i+v.length<=t.length;i++){
    const cand=t.slice(i,i+v.length);
    if(cand===v)continue;
    if(cand.slice(0,surnameLen)!==v.slice(0,surnameLen))continue;
    let diff=0,ok=true;
    for(let j=surnameLen;j<v.length;j++){
      if(cand[j]===v[j])continue;
      diff++;
      const sim=SIMILAR_MAP.get(v[j]);
      if(!sim||!sim.has(cand[j])){ok=false;break;}
    }
    if(!ok||diff!==1)continue;
    if(!isValidName(cand))continue;
    out.add(cand);
  }
  return [...out];
}

/* 預設換成代號：依識別出的資料產生同格式遮罩，○ 為全型 U+25CB，可再編輯 */
const ORG_SUFFIX_MAP=[["股份有限公司","公司"],["有限公司","公司"],["（股）公司","公司"],["(股)公司","公司"],["（有）公司","公司"],["(有)公司","公司"],["股份有限","公司"],["股份有","公司"],["有限公","公司"],["機械廠","廠"],["畜牧場","畜牧場"],
 ["基金會","基金會"],["合作社","合作社"],["企業社","企業社"],["事務所","事務所"],["工作室","工作室"],
 ["信用部","信用部"],["分行","分行"],["分社","分社"],["信用合作社","信用合作社"],["合作金庫","合作金庫"],["農會","農會"],["漁會","漁會"],["銀行","銀行"],["商行","商行"],
 ["協會","協會"],["牧場","牧場"],["農場","農場"],["工廠","工廠"],["行號","行號"],
 ["診所","診所"],["醫院","醫院"],["學校","學校"],["公司","公司"],
 ["廠","廠"],["行","行"],["社","社"],["店","店"],["場","場"]];
const CITY_PREFIX=["台北市","臺北市","新北市","桃園市","台中市","臺中市","台南市","臺南市","高雄市",
 "基隆市","新竹市","嘉義市","新竹縣","苗栗縣","彰化縣","南投縣","雲林縣","嘉義縣","屏東縣",
 "宜蘭縣","花蓮縣","台東縣","臺東縣","澎湖縣","金門縣","連江縣"];
function defaultCode(cat,original){
  const v=String(original||"").replace(/\s+/g,"");
  const O="○";
  if(!v)return "["+O+O+O+"]";
  switch(cat){
    case "人名":{
      const tn=parseTitleName(v);
      if(tn)return "["+tn.surname+O.repeat(tn.given.length)+"]"+tn.title;
      const comp=COMPOUND_SURNAMES.find(s=>v.startsWith(s)&&v.length>s.length);
      if(comp)return "["+comp+O.repeat(Math.max(1,v.length-comp.length))+"]";
      return "["+v[0]+O.repeat(Math.max(1,v.length-1))+"]";
    }
    case "公司":{
      for(const [suf,keep] of ORG_SUFFIX_MAP)
        if(v.endsWith(suf)&&v.length>suf.length)return "["+v[0]+O+O+keep+"]";
      return "["+v[0]+O+O+"]";
    }
    case "地址":{
      const city=CITY_PREFIX.find(c=>v.includes(c));
      if(city){const pre=v.slice(0,v.indexOf(city));return "["+pre+city+O+O+O+"]";}
      return "["+O+O+O+"]";
    }
    case "身分證":{
      const m=v.match(/^([A-Za-z])(\d+)$/);
      if(m)return "["+m[1].toUpperCase()+O.repeat(m[2].length)+"]";
      return "["+v.replace(/[0-9A-Za-z]/g,O)+"]";
    }
    case "電話":{
      let seen=0;
      return "["+v.replace(/\d/g,d=>(++seen<=4?d:O))+"]";
    }
    case "Email":{
      const at=v.indexOf("@");
      if(at>0)return "["+v[0]+O+O+O+"@"+O+O+O+"]";
      return "["+v[0]+O+O+O+"]";
    }
    case "生日":
      return "["+v.replace(/\d/g,O)+"]";
    case "帳號":{
      const digits=v.replace(/\D/g,"");
      let seen=0;
      return "["+v.replace(/\d/g,d=>(++seen>digits.length-2?d:O))+"]";
    }
    case "印章":return "[印章"+O+O+"]";
    case "簽名":return "[簽名"+O+O+"]";
    default:{
      if(/^[\d\-]+$/.test(v))return "["+v.replace(/\d/g,O)+"]";
      return "["+v[0]+O+O+"]";
    }
  }
}
function uniqueDefaultCode(cat,original,used){
  const base=defaultCode(cat,original);
  if(!used.has(base))return base;
  for(let n=2;;n++){
    const c=base.slice(0,-1)+n+"]";
    if(!used.has(c))return c;
  }
}

function countOccurrences(text,value,aliases){
if(!value)return 0;
const t=String(text||"").replace(/\s+/g,"");
let n=0;
for(const raw of [value,...(aliases||[])]){
const v=String(raw).replace(/\s+/g,"");
if(!v)continue;let i=0;
while((i=t.indexOf(v,i))!==-1){
const before=t[i-1]||"",after=t[i+v.length]||"";
if(!(/[0-9A-Za-z]/.test(v[0])&&/[0-9A-Za-z]/.test(before))&&!(/[0-9]/.test(v[v.length-1])&&/[0-9]/.test(after)))n++;
i+=v.length;}
}
return n;
}
function escapeRegExp(s){return String(s).replace(/[.*+?^${}()|[\]\\]/g,"\\$&");}
/* items: [{cat,original,code,checked}] -> replace in text, longest first.
容忍 OCR 空格（王 小 明 / A 123456789）與身分證連字號。 */
function replaceText(text,items,occState){
const matches=findItemMatches(text,items,occState);
if(!matches.length)return text;
let out="",i=0;
for(const mt of matches){out+=text.slice(i,mt.a)+mt.code;i=mt.b;}
return out+text.slice(i);
}


/* ===== ZIP read/write (store on write; deflate read via DecompressionStream) ===== */
const CRC_TABLE=(()=>{const t=[];for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0;}return t;})();
function crc32(bytes){let c=0xFFFFFFFF;for(let i=0;i<bytes.length;i++)c=CRC_TABLE[(c^bytes[i])&0xFF]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
async function inflateRaw(bytes){
  if(typeof DecompressionStream==="undefined")throw new Error("瀏覽器不支援解壓縮，請改用新版 Edge 或 Chrome");
  const ds=new DecompressionStream("deflate-raw");
  const stream=new Blob([bytes]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function unzip(arrayBuffer){
  const buf=new Uint8Array(arrayBuffer);
  const dv=new DataView(arrayBuffer);
  let eocd=-1;
  for(let i=buf.length-22;i>=Math.max(0,buf.length-22-65536);i--){
    if(dv.getUint32(i,true)===0x06054b50){eocd=i;break;}
  }
  if(eocd<0)throw new Error("檔案格式不正確（找不到 ZIP 結構）");
  const count=dv.getUint16(eocd+10,true);
  let off=dv.getUint32(eocd+16,true);
  const files=new Map();const order=[];
  const dec=new TextDecoder("utf-8");
  for(let n=0;n<count;n++){
    if(dv.getUint32(off,true)!==0x02014b50)break;
    const method=dv.getUint16(off+10,true);
    const compSize=dv.getUint32(off+20,true);
    const nameLen=dv.getUint16(off+28,true);
    const extraLen=dv.getUint16(off+30,true);
    const commentLen=dv.getUint16(off+32,true);
    const localOff=dv.getUint32(off+42,true);
    const name=dec.decode(buf.slice(off+46,off+46+nameLen));
    // local header
    const lNameLen=dv.getUint16(localOff+26,true);
    const lExtraLen=dv.getUint16(localOff+28,true);
    const dataStart=localOff+30+lNameLen+lExtraLen;
    const comp=buf.slice(dataStart,dataStart+compSize);
    let data;
    if(method===0)data=comp;
    else if(method===8)data=await inflateRaw(comp);
    else throw new Error("不支援的壓縮方式："+name);
    files.set(name,data);order.push(name);
    off+=46+nameLen+extraLen+commentLen;
  }
  return {files,order};
}
function zipStore(entries){ // entries: [{name,data:Uint8Array}]
  const enc=new TextEncoder();
  const chunks=[];const central=[];let offset=0;
  for(const e of entries){
    const nameBytes=enc.encode(e.name);
    const crc=crc32(e.data);const size=e.data.length;
    const lh=new DataView(new ArrayBuffer(30));
    lh.setUint32(0,0x04034b50,true);lh.setUint16(4,20,true);lh.setUint16(6,0x0800,true);
    lh.setUint16(8,0,true);lh.setUint16(10,0,true);lh.setUint16(12,0x21,true);
    lh.setUint32(14,crc,true);lh.setUint32(18,size,true);lh.setUint32(22,size,true);
    lh.setUint16(26,nameBytes.length,true);lh.setUint16(28,0,true);
    chunks.push(new Uint8Array(lh.buffer),nameBytes,e.data);
    const ch=new DataView(new ArrayBuffer(46));
    ch.setUint32(0,0x02014b50,true);ch.setUint16(4,20,true);ch.setUint16(6,20,true);
    ch.setUint16(8,0x0800,true);ch.setUint16(10,0,true);ch.setUint16(12,0,true);ch.setUint16(14,0x21,true);
    ch.setUint32(16,crc,true);ch.setUint32(20,size,true);ch.setUint32(24,size,true);
    ch.setUint16(28,nameBytes.length,true);ch.setUint32(42,offset,true);
    central.push(new Uint8Array(ch.buffer),nameBytes);
    offset+=30+nameBytes.length+size;
  }
  const centralSize=central.reduce((s,c)=>s+c.length,0);
  const eo=new DataView(new ArrayBuffer(22));
  eo.setUint32(0,0x06054b50,true);eo.setUint16(8,entries.length,true);eo.setUint16(10,entries.length,true);
  eo.setUint32(12,centralSize,true);eo.setUint32(16,offset,true);
  const all=[...chunks,...central,new Uint8Array(eo.buffer)];
  const total=all.reduce((s,c)=>s+c.length,0);
  const out=new Uint8Array(total);let p=0;
  for(const c of all){out.set(c,p);p+=c.length;}
  return out;
}

/* ===== Word (.docx) XML ===== */
function xmlTextOf(fragment,tag){
  // concat text of <w:t> or <t> etc.
  const re=new RegExp("<"+tag+"(?:\\s[^>]*)?>([\\s\\S]*?)</"+tag+">","g");
  let s="",m;
  while((m=re.exec(fragment)))s+=unescXml(m[1]);
  return s;
}
function docxParagraphs(xml){
  // returns [{xml, text}] for each w:p (non-nested assumption, good enough for body/headers)
  const out=[];const re=/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>|<w:p(?:\s[^>]*)?\/>/g;let m;
  while((m=re.exec(xml))){
    let text="";
    const parts=m[0].split(/(<w:tab[^>]*\/>|<w:br[^>]*\/>|<w:t(?:\s[^>]*)?>[\s\S]*?<\/w:t>)/g);
    for(const part of parts){
      if(/^<w:tab/.test(part))text+=" ";
      else if(/^<w:br/.test(part))text+="\n";
      else if(/^<w:t/.test(part))text+=unescXml(part.replace(/<[^>]+>/g,""));
    }
    out.push({xml:m[0],text});
  }
  return out;
}
function findItemMatches(text,items,occState){
  // occState 跨段落/儲存格累計每個資料的出現序號；
  // it.except 裡的序號 = 使用者指定「只刪除這個地方」的例外，不取代。
  const active=items.filter(i=>i.checked&&i.original)
    .map(i=>({id:i.id,code:i.code,except:i.except||[],
      origs:[i.original,...(i.aliases||[])].map(o=>String(o).replace(/\s+/g,"")).filter(Boolean)}))
    .filter(i=>i.origs.length)
    .sort((a,b)=>Math.max(...b.origs.map(o=>o.length))-Math.max(...a.origs.map(o=>o.length)));
  const found=[];
  for(const it of active){
    // 同一項的本名+形近變體一起找，依出現位置排序後才編號（例外序號才對得上）
    const raw=[];
    for(const orig of it.origs){
      let re;
      if(orig.length>=2&&orig.length<=40)
        re=new RegExp(orig.split("").map(escapeRegExp).join("[\\s\\-]*"),"g");
      else re=new RegExp(escapeRegExp(orig),"g");
      let m;
      while((m=re.exec(text))){
        if(!m[0]){re.lastIndex++;continue;}
        raw.push({a:m.index,b:m.index+m[0].length});
      }
    }
    raw.sort((x,y)=>x.a-y.a||y.b-x.b);
    for(const r of raw){
      let occ=null;
      if(occState){occ=occState[it.id]||0;occState[it.id]=occ+1;}
      if(occ!==null&&it.except.includes(occ))continue;
      if(found.some(f=>r.a<f.b&&r.b>f.a))continue;
      found.push({a:r.a,b:r.b,code:it.code,id:it.id,occ});
    }
  }
  return found.sort((x,y)=>x.a-y.a);
}
function replaceInTextNodes(fragment,tag,items,occState){
  // Replace inside <tag> text nodes only, preserving every other byte of the
  // XML (paragraph/table/run properties, mixed formatting, breaks, tabs).
  // A match spanning several runs puts the code in the first run (keeping
  // that run's formatting) and clears the matched chars from the rest.
  const re=new RegExp("<"+tag+"(?:\\s[^>]*)?>([\\s\\S]*?)</"+tag+">","g");
  const nodes=[];let m,concat="";
  while((m=re.exec(fragment))){
    const text=unescXml(m[1]);
    nodes.push({start:m.index,end:m.index+m[0].length,open:m[0].slice(0,m[0].indexOf(">")+1),
      text,from:concat.length,to:concat.length+text.length});
    concat+=text;
  }
  if(!nodes.length)return fragment;
  const matches=findItemMatches(concat,items,occState);
  if(!matches.length)return fragment;
  const newTexts=nodes.map(n=>{
    let out="",i=n.from;
    for(const mt of matches){
      if(mt.b<=n.from||mt.a>=n.to)continue;
      const a=Math.max(mt.a,n.from),b=Math.min(mt.b,n.to);
      if(i<a)out+=concat.slice(i,a);
      if(mt.a>=n.from&&mt.a<n.to)out+=mt.code;
      i=b;
    }
    if(i<n.to)out+=concat.slice(i,n.to);
    return out;
  });
  let result="",pos=0;
  nodes.forEach((n,idx)=>{
    result+=fragment.slice(pos,n.start);
    let open=n.open;
    if(/^\s|\s$/.test(newTexts[idx])&&!/xml:space/.test(open))
      open=open.replace(/>$/,' xml:space="preserve">');
    result+=open+escXml(newTexts[idx])+"</"+tag+">";
    pos=n.end;
  });
  result+=fragment.slice(pos);
  return result;
}
function replaceInDocxXml(xml,items,occState){
  return xml.replace(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g,
    (pXml)=>replaceInTextNodes(pXml,"w:t",items,occState));
}
function docxAllText(files){
  const dec=new TextDecoder("utf-8");let texts=[];
  for(const [name,data] of files){
    if(/^word\/(document|header\d*|footer\d*|footnotes|endnotes|comments)\.xml$/.test(name)){
      texts.push(docxParagraphs(dec.decode(data)).map(p=>p.text).join("\n"));
    }
  }
  return texts.join("\n");
}
/* ===== Excel (.xlsx) XML ===== */
function xlsxSharedStrings(xml){
  const out=[];const re=/<si>[\s\S]*?<\/si>/g;let m;
  while((m=re.exec(xml)))out.push(xmlTextOf(m[0],"t"));
  return out;
}
function replaceInSharedStrings(xml,items,occState){
  return xml.replace(/<si>[\s\S]*?<\/si>/g,(si)=>replaceInTextNodes(si,"t",items,occState));
}
function replaceInSheetInline(xml,items,occState){
  return xml.replace(/<is>[\s\S]*?<\/is>/g,(is)=>replaceInTextNodes(is,"t",items,occState));
}
function xlsxSheets(files){
  const dec=new TextDecoder("utf-8");
  const wb=files.has("xl/workbook.xml")?dec.decode(files.get("xl/workbook.xml")):"";
  const rels=files.has("xl/_rels/workbook.xml.rels")?dec.decode(files.get("xl/_rels/workbook.xml.rels")):"";
  const relMap={};
  let m;const relRe=/<Relationship\b[^>]*>/g;
  while((m=relRe.exec(rels))){
    const id=(m[0].match(/\bId="([^"]+)"/)||[])[1];
    const target=(m[0].match(/\bTarget="([^"]+)"/)||[])[1];
    if(id&&target)relMap[id]=target;
  }
  const sheets=[];const shRe=/<sheet[^>]*name="([^"]*)"[^>]*r:id="([^"]+)"/g;
  while((m=shRe.exec(wb))){
    let target=relMap[m[2]]||"";
    if(target.startsWith("/"))target=target.slice(1);
    else if(!target.startsWith("xl/"))target="xl/"+target.replace(/^\.\//,"");
    target=target.replace(/^xl\/xl\//,"xl/");
    sheets.push({name:unescXml(m[1]),path:target});
  }
  if(!sheets.length){
    for(const name of files.keys())if(/^xl\/worksheets\/sheet\d+\.xml$/.test(name))sheets.push({name:name,path:name});
  }
  return sheets;
}
function xlsxSheetRows(xml,shared){
  const rows=[];const rowRe=/<row(?:\s[^>]*)?>([\s\S]*?)<\/row>/g;let m;
  while((m=rowRe.exec(xml))){
    const cells=[];const cellRe=/<c\s([^>]*)>([\s\S]*?)<\/c>|<c\s([^>]*)\/>/g;let cm;
    while((cm=cellRe.exec(m[1]))){
      const attrs=cm[1]||cm[3]||"";const inner=cm[2]||"";
      const type=(attrs.match(/t="([^"]+)"/)||[])[1]||"n";
      let val="";
      if(type==="s"){const v=(inner.match(/<v>([\s\S]*?)<\/v>/)||[])[1];val=shared[+v]??"";}
      else if(type==="inlineStr"){val=xmlTextOf(inner,"t");}
      else if(type==="str"||type==="e"){val=unescXml((inner.match(/<v>([\s\S]*?)<\/v>/)||[])[1]||"");}
      else{val=(inner.match(/<v>([\s\S]*?)<\/v>/)||[])[1]||"";}
      cells.push(val);
    }
    if(cells.some(c=>c!==""))rows.push(cells);
  }
  return rows;
}
function xlsxAllText(files){
  const dec=new TextDecoder("utf-8");let parts=[];
  if(files.has("xl/sharedStrings.xml"))parts.push(xlsxSharedStrings(dec.decode(files.get("xl/sharedStrings.xml"))).join("\n"));
  for(const [name,data] of files){
    if(/^xl\/worksheets\/sheet\d+\.xml$/.test(name)){
      const xml=dec.decode(data);
      const inline=[];let m;const re=/<is>[\s\S]*?<\/is>/g;
      while((m=re.exec(xml)))inline.push(xmlTextOf(m[0],"t"));
      parts.push(inline.join("\n"));
    }
  }
  return parts.join("\n");
}

/* ===== Minimal PDF writer (JPEG pages) ===== */
function buildPdf(pages){ // pages: [{jpeg:Uint8Array,width,height,pageW,pageH}] points
  const enc=new TextEncoder();
  const objects=[]; // {body:Uint8Array}
  const addObj=(body)=>{objects.push(typeof body==="string"?enc.encode(body):body);return objects.length;};
  // reserve 1=Catalog 2=Pages, filled later
  objects.push(null,null);
  const pageObjNums=[];
  for(const p of pages){
    const imgNum=addObj(null);
    const content="q "+p.pageW.toFixed(2)+" 0 0 "+p.pageH.toFixed(2)+" 0 0 cm /Im0 Do Q";
    const contentNum=addObj("<< /Length "+content.length+" >>\nstream\n"+content+"\nendstream");
    const pageNum=addObj("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+p.pageW.toFixed(2)+" "+p.pageH.toFixed(2)+"] /Resources << /XObject << /Im0 "+imgNum+" 0 R >> >> /Contents "+contentNum+" 0 R >>");
    const imgHead=enc.encode("<< /Type /XObject /Subtype /Image /Width "+p.width+" /Height "+p.height+" /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+p.jpeg.length+" >>\nstream\n");
    const imgTail=enc.encode("\nendstream");
    const imgBody=new Uint8Array(imgHead.length+p.jpeg.length+imgTail.length);
    imgBody.set(imgHead,0);imgBody.set(p.jpeg,imgHead.length);imgBody.set(imgTail,imgHead.length+p.jpeg.length);
    objects[imgNum-1]=imgBody;
    pageObjNums.push(pageNum);
  }
  objects[0]=enc.encode("<< /Type /Catalog /Pages 2 0 R >>");
  objects[1]=enc.encode("<< /Type /Pages /Kids ["+pageObjNums.map(n=>n+" 0 R").join(" ")+"] /Count "+pageObjNums.length+" >>");
  let out=[enc.encode("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n")];
  let offset=out[0].length;const offsets=[0];
  objects.forEach((body,i)=>{
    offsets.push(offset);
    const head=enc.encode((i+1)+" 0 obj\n");const tail=enc.encode("\nendobj\n");
    out.push(head,body,tail);offset+=head.length+body.length+tail.length;
  });
  const xrefPos=offset;
  let xref="xref\n0 "+(objects.length+1)+"\n0000000000 65535 f \n";
  for(let i=1;i<=objects.length;i++)xref+=String(offsets[i]).padStart(10,"0")+" 00000 n \n";
  xref+="trailer\n<< /Size "+(objects.length+1)+" /Root 1 0 R >>\nstartxref\n"+xrefPos+"\n%%EOF";
  out.push(enc.encode(xref));
  const total=out.reduce((s,c)=>s+c.length,0);
  const res=new Uint8Array(total);let p=0;
  for(const c of out){res.set(c,p);p+=c.length;}
  return res;
}

/* ===== OCR 可選取文字 PDF：原頁面圖片 + 隱形文字層（render mode 3）=====
   pages: [{jpeg,width,height,pageW,pageH,words:[{text,x,y,w,h}]}]
   words 座標為 0~1 正規化（左上原點）。文字以 Identity-H CID 字型寫入，
   附 ToUnicode 對照表，閱讀器可選取/複製/搜尋；字型不內嵌，
   因為文字不可見（3 Tr），不需要真的字形。 */
function buildOcrPdf(pages){
  const enc=new TextEncoder();
  const objects=[];
  const addObj=(body)=>{objects.push(typeof body==="string"?enc.encode(body):body);return objects.length;};
  objects.push(null,null); // 1=Catalog 2=Pages，稍後填
  // 收集所有用到的字元，逐一給 CID
  const cidOf=new Map();
  const cleanWord=(t)=>String(t||"").replace(/[\u0000-\u001f\u007f]/g,"").trim();
  for(const p of pages)for(const w of (p.words||[])){
    for(const ch of cleanWord(w.text))if(!cidOf.has(ch))cidOf.set(ch,cidOf.size+1);
  }
  if(!cidOf.has(" "))cidOf.set(" ",cidOf.size+1);
  const hex2=(n)=>n.toString(16).padStart(4,"0").toUpperCase();
  const utf16Hex=(s)=>{
    let out="";
    for(let i=0;i<s.length;i++)out+=hex2(s.charCodeAt(i));
    return out;
  };
  // ToUnicode CMap
  const entries=[...cidOf.entries()];
  let cmap="/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n"+
    "/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n"+
    "/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n"+
    "1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n";
  for(let i=0;i<entries.length;i+=100){
    const chunk=entries.slice(i,i+100);
    cmap+=chunk.length+" beginbfchar\n";
    for(const [ch,cid] of chunk)cmap+="<"+hex2(cid)+"> <"+utf16Hex(ch)+">\n";
    cmap+="endbfchar\n";
  }
  cmap+="endcmap\nCMapName currentdict /CMap defineresource pop\nend\nend";
  const toUniNum=addObj("<< /Length "+cmap.length+" >>\nstream\n"+cmap+"\nendstream");
  const descNum=addObj("<< /Type /FontDescriptor /FontName /OCRHidden /Flags 4 "+
    "/FontBBox [0 -200 1000 900] /Ascent 800 /Descent -200 /CapHeight 700 /StemV 80 /ItalicAngle 0 >>");
  const cidFontNum=addObj("<< /Type /Font /Subtype /CIDFontType2 /BaseFont /OCRHidden "+
    "/CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> "+
    "/FontDescriptor "+descNum+" 0 R /DW 1000 >>");
  const fontNum=addObj("<< /Type /Font /Subtype /Type0 /BaseFont /OCRHidden "+
    "/Encoding /Identity-H /DescendantFonts ["+cidFontNum+" 0 R] /ToUnicode "+toUniNum+" 0 R >>");
  const pageObjNums=[];
  for(const p of pages){
    const imgNum=addObj(null);
    // 文字依閱讀順序（先上到下、再左到右）輸出，複製出來順序才對
    const words=(p.words||[]).map(w=>({text:cleanWord(w.text),x:w.x,y:w.y,w:w.w,h:w.h}))
      .filter(w=>w.text&&w.w>0&&w.h>0)
      .sort((a,b)=>{
        const lineA=Math.round(a.y/Math.max(a.h,0.001)),lineB=Math.round(b.y/Math.max(b.h,0.001));
        if(Math.abs(a.y-b.y)>Math.min(a.h,b.h)*0.6)return a.y-b.y;
        return a.x-b.x;
      });
    let content="q "+p.pageW.toFixed(2)+" 0 0 "+p.pageH.toFixed(2)+" 0 0 cm /Im0 Do Q\n";
    for(const w of words){
      const text=w.text+" ";
      const chars=[...text];
      const fontSize=Math.max(4,w.h*p.pageH);
      const wordWPt=Math.max(4,w.w*p.pageW);
      // 每個字寬 1em（DW 1000），用水平縮放 Tz 把文字拉到和原字一樣寬
      const tz=Math.max(10,Math.min(1000,100*wordWPt/(chars.length*fontSize)));
      const x=w.x*p.pageW;
      const baseline=p.pageH-(w.y+w.h)*p.pageH+fontSize*0.18;
      const hex=chars.map(ch=>hex2(cidOf.get(ch)||cidOf.get(" "))).join("");
      content+="BT 3 Tr /F0 "+fontSize.toFixed(2)+" Tf "+tz.toFixed(1)+" Tz 1 0 0 1 "+
        x.toFixed(2)+" "+baseline.toFixed(2)+" Tm <"+hex+"> Tj ET\n";
    }
    const contentBytes=enc.encode(content);
    const contentNum=addObj((()=>{
      const head=enc.encode("<< /Length "+contentBytes.length+" >>\nstream\n");
      const tail=enc.encode("\nendstream");
      const body=new Uint8Array(head.length+contentBytes.length+tail.length);
      body.set(head,0);body.set(contentBytes,head.length);body.set(tail,head.length+contentBytes.length);
      return body;
    })());
    const pageNum=addObj("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+p.pageW.toFixed(2)+" "+p.pageH.toFixed(2)+
      "] /Resources << /XObject << /Im0 "+imgNum+" 0 R >> /Font << /F0 "+fontNum+" 0 R >> >> /Contents "+contentNum+" 0 R >>");
    const imgHead=enc.encode("<< /Type /XObject /Subtype /Image /Width "+p.width+" /Height "+p.height+
      " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length "+p.jpeg.length+" >>\nstream\n");
    const imgTail=enc.encode("\nendstream");
    const imgBody=new Uint8Array(imgHead.length+p.jpeg.length+imgTail.length);
    imgBody.set(imgHead,0);imgBody.set(p.jpeg,imgHead.length);imgBody.set(imgTail,imgHead.length+p.jpeg.length);
    objects[imgNum-1]=imgBody;
    pageObjNums.push(pageNum);
  }
  objects[0]=enc.encode("<< /Type /Catalog /Pages 2 0 R >>");
  objects[1]=enc.encode("<< /Type /Pages /Kids ["+pageObjNums.map(n=>n+" 0 R").join(" ")+"] /Count "+pageObjNums.length+" >>");
  let out=[enc.encode("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n")];
  let offset=out[0].length;const offsets=[0];
  objects.forEach((body,i)=>{
    offsets.push(offset);
    const head=enc.encode((i+1)+" 0 obj\n");const tail=enc.encode("\nendobj\n");
    out.push(head,body,tail);offset+=head.length+body.length+tail.length;
  });
  const xrefPos=offset;
  let xref="xref\n0 "+(objects.length+1)+"\n0000000000 65535 f \n";
  for(let i=1;i<=objects.length;i++)xref+=String(offsets[i]).padStart(10,"0")+" 00000 n \n";
  xref+="trailer\n<< /Size "+(objects.length+1)+" /Root 1 0 R >>\nstartxref\n"+xrefPos+"\n%%EOF";
  out.push(enc.encode(xref));
  const total=out.reduce((s,c)=>s+c.length,0);
  const res=new Uint8Array(total);let p=0;
  for(const c of out){res.set(c,p);p+=c.length;}
  return res;
}

/* ===== Excel 高保真格線預覽：欄寬/列高/合併/樣式 ===== */
function xlColIndex(ref){let n=0;for(const ch of ref){if(ch>="A"&&ch<="Z")n=n*26+(ch.charCodeAt(0)-64);else break;}return n-1;}
function xlColName(i){let s="";i++;while(i>0){const m=(i-1)%26;s=String.fromCharCode(65+m)+s;i=(i-m-1)/26;}return s;}
function xlAttr(tag,name){const m=tag.match(new RegExp(name+'="([^"]*)"'));return m?unescXml(m[1]):null;}
function xlColor(el){
  if(!el)return null;
  const rgb=xlAttr(el,"rgb");
  if(rgb&&rgb.length>=6)return "#"+rgb.slice(-6);
  return null;
}
function xlsxStyles(files){
  const dec=new TextDecoder("utf-8");
  const xml=files.has("xl/styles.xml")?dec.decode(files.get("xl/styles.xml")):"";
  const numFmts={0:"General",1:"0",2:"0.00",3:"#,##0",4:"#,##0.00",9:"0%",10:"0.00%",
    14:"yyyy/m/d",15:"d-mmm-yy",16:"d-mmm",17:"mmm-yy",20:"h:mm",21:"h:mm:ss",22:"yyyy/m/d h:mm",
    49:"@"};
  let m;const nfRe=/<numFmt[^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g;
  while((m=nfRe.exec(xml)))numFmts[+m[1]]=unescXml(m[2]);
  const section=(tag)=>{const mm=xml.match(new RegExp("<"+tag+"[^>]*>([\\s\\S]*?)</"+tag+">"));return mm?mm[1]:"";};
  const fonts=[];const fontRe=/<font>([\s\S]*?)<\/font>/g;
  while((m=fontRe.exec(section("fonts")))){
    const f=m[1];
    fonts.push({
      name:xlAttr((f.match(/<name[^>]*\/>/)||[""])[0],"val"),
      size:parseFloat(xlAttr((f.match(/<sz[^>]*\/>/)||[""])[0],"val"))||11,
      bold:/<b(\s[^>]*)?\/>|<b>/.test(f),italic:/<i(\s[^>]*)?\/>/.test(f),
      color:xlColor((f.match(/<color[^>]*\/>/)||[])[0])
    });
  }
  const fills=[];const fillRe=/<fill>([\s\S]*?)<\/fill>/g;
  while((m=fillRe.exec(section("fills")))){
    const fg=(m[1].match(/<fgColor[^>]*\/>/)||[])[0];
    const pat=xlAttr((m[1].match(/<patternFill[^>]*>/)||[""])[0],"patternType");
    fills.push(pat&&pat!=="none"?xlColor(fg):null);
  }
  const borders=[];const borderRe=/<border[^>]*>([\s\S]*?)<\/border>/g;
  while((m=borderRe.exec(section("borders")))){
    const b={};
    for(const side of ["left","right","top","bottom"]){
      const sm=m[1].match(new RegExp("<"+side+"([^>]*)>([\\s\\S]*?)</"+side+">|<"+side+"([^>]*)/>"));
      if(!sm){b[side]=null;continue;}
      const style=xlAttr(sm[0],"style");
      if(!style){b[side]=null;continue;}
      const color=xlColor((sm[0].match(/<color[^>]*\/>/)||[])[0])||"#666";
      const w=style==="medium"||style==="thick"?"2px":"1px";
      const st=style==="dashed"?"dashed":style==="dotted"?"dotted":style==="double"?"double":"solid";
      b[side]=w+" "+st+" "+color;
    }
    borders.push(b);
  }
  const xfs=[];const xfSection=section("cellXfs");
  const xfRe=/<xf\s([^>]*?)(?:\/>|>([\s\S]*?)<\/xf>)/g;
  while((m=xfRe.exec(xfSection))){
    const attrs=m[1],inner=m[2]||"";
    const al=(inner.match(/<alignment([^>]*)\/>/)||[])[1]||"";
    xfs.push({
      numFmtId:+(xlAttr(attrs,"numFmtId")||0),
      fontId:+(xlAttr(attrs,"fontId")||0),
      fillId:+(xlAttr(attrs,"fillId")||0),
      borderId:+(xlAttr(attrs,"borderId")||0),
      horiz:xlAttr(al,"horizontal"),vert:xlAttr(al,"vertical"),
      wrap:xlAttr(al,"wrapText")==="1"
    });
  }
  return {numFmts,fonts,fills,borders,xfs};
}
function xlFormatValue(raw,xf,styles){
  if(raw===""||raw==null)return "";
  const fmt=styles.numFmts[xf?xf.numFmtId:0]||"General";
  const num=Number(raw);
  if(!Number.isFinite(num))return String(raw);
  if(/[ymd]/i.test(fmt)&&!/[$€¥£]|#,##0/.test(fmt)&&num>20000&&num<80000){
    const d=new Date(Math.round((num-25569)*86400*1000));
    return d.getUTCFullYear()+"/"+(d.getUTCMonth()+1)+"/"+d.getUTCDate();
  }
  if(/%/.test(fmt))return (num*100).toFixed(/0\.00%/.test(fmt)?2:0)+"%";
  if(/#,##0/.test(fmt))return num.toLocaleString("en-US",{minimumFractionDigits:/\.00/.test(fmt)?2:0,maximumFractionDigits:/\.00/.test(fmt)?2:0});
  return String(raw);
}
function xlCellCss(xf,styles){
  if(!xf)return "";
  const f=styles.fonts[xf.fontId]||{};
  const parts=[];
  if(f.name)parts.push("font-family:'"+f.name.replace(/'/g,"")+"','Microsoft JhengHei',sans-serif");
  if(f.size)parts.push("font-size:"+Math.round(f.size*1.333)+"px");
  if(f.bold)parts.push("font-weight:700");
  if(f.italic)parts.push("font-style:italic");
  if(f.color&&f.color.toLowerCase()!=="#000000")parts.push("color:"+f.color);
  const fill=styles.fills[xf.fillId];
  if(fill)parts.push("background:"+fill);
  if(xf.horiz&&["left","center","right","justify"].includes(xf.horiz))parts.push("text-align:"+xf.horiz);
  if(xf.vert)parts.push("vertical-align:"+(xf.vert==="center"?"middle":xf.vert));
  parts.push("white-space:"+(xf.wrap?"pre-wrap":"pre"));
  const b=styles.borders[xf.borderId];
  if(b)for(const side of ["left","right","top","bottom"])if(b[side])parts.push("border-"+side+":"+b[side]);
  return parts.join(";");
}
function xlsxSheetGrid(files,sheetPath,shared,styles){
  const dec=new TextDecoder("utf-8");
  const xml=files.has(sheetPath)?dec.decode(files.get(sheetPath)):"";
  const fmtPr=(xml.match(/<sheetFormatPr[^>]*\/>/)||[""])[0];
  const defColW=parseFloat(xlAttr(fmtPr,"defaultColWidth"))||8.43;
  const defRowH=parseFloat(xlAttr(fmtPr,"defaultRowHeight"))||15;
  const colWidths={};
  let m;const colRe=/<col\s([^>]*)\/>/g;
  while((m=colRe.exec(xml))){
    const min=+(xlAttr(m[1],"min")||1),max=+(xlAttr(m[1],"max")||min);
    const w=parseFloat(xlAttr(m[1],"width"));
    const hidden=xlAttr(m[1],"hidden")==="1";
    for(let c=min-1;c<max;c++)colWidths[c]=hidden?0:(Number.isFinite(w)?w:defColW);
  }
  const merges={};const covered=new Set();
  const mergeRe=/<mergeCell[^>]*ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g;
  while((m=mergeRe.exec(xml))){
    const c1=xlColIndex(m[1]),r1=+m[2]-1,c2=xlColIndex(m[3]),r2=+m[4]-1;
    merges[r1+","+c1]={colspan:c2-c1+1,rowspan:r2-r1+1};
    for(let r=r1;r<=r2;r++)for(let c=c1;c<=c2;c++)if(r!==r1||c!==c1)covered.add(r+","+c);
  }
  const rows=new Map();let maxRow=0,maxCol=0;
  const rowRe=/<row\s([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g;
  while((m=rowRe.exec(xml))){
    const rIdx=(+(xlAttr(m[1],"r")||0))-1;
    if(rIdx<0)continue;
    const ht=parseFloat(xlAttr(m[1],"ht"));
    const hidden=xlAttr(m[1],"hidden")==="1";
    const row={index:rIdx,heightPx:hidden?0:Math.round((Number.isFinite(ht)?ht:defRowH)*1.333),cells:new Map()};
    const inner=m[2]||"";
    const cellRe=/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;let cm;
    while((cm=cellRe.exec(inner))){
      const attrs=cm[1],cInner=cm[2]||"";
      const ref=xlAttr(attrs,"r")||"";
      const colM=ref.match(/^([A-Z]+)/);
      if(!colM)continue;
      const cIdx=xlColIndex(colM[1]);
      const type=xlAttr(attrs,"t")||"n";
      const xf=styles.xfs[+(xlAttr(attrs,"s")||0)]||null;
      let val="";
      if(type==="s"){const v=(cInner.match(/<v>([\s\S]*?)<\/v>/)||[])[1];val=shared[+v]??"";}
      else if(type==="inlineStr"){val=xmlTextOf(cInner,"t");}
      else if(type==="str"||type==="e"){val=unescXml((cInner.match(/<v>([\s\S]*?)<\/v>/)||[])[1]||"");}
      else if(type==="b"){val=((cInner.match(/<v>([\s\S]*?)<\/v>/)||[])[1]==="1")?"TRUE":"FALSE";}
      else{val=xlFormatValue((cInner.match(/<v>([\s\S]*?)<\/v>/)||[])[1]||"",xf,styles);}
      row.cells.set(cIdx,{value:String(val),css:xlCellCss(xf,styles)});
      if(cIdx>maxCol)maxCol=cIdx;
    }
    rows.set(rIdx,row);
    if(rIdx>maxRow)maxRow=rIdx;
  }
  for(const key of Object.keys(merges)){
    const [r,c]=key.split(",").map(Number);
    if(r+merges[key].rowspan-1>maxRow)maxRow=r+merges[key].rowspan-1;
    if(c+merges[key].colspan-1>maxCol)maxCol=c+merges[key].colspan-1;
  }
  maxRow=Math.min(maxRow,1999);maxCol=Math.min(maxCol,99);
  const cols=[];
  for(let c=0;c<=maxCol;c++){
    const w=colWidths[c]!==undefined?colWidths[c]:defColW;
    cols.push(Math.max(0,Math.round(w*7+5)));
  }
  return {cols,rows,maxRow,maxCol,merges,covered,defRowH};
}

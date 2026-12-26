// Run before either local parsing or cloud classification. A named payee
// grants no access to that person's account. Only the current demo is visible.
export function bankBoundary(raw) {
  const t = raw.normalize('NFKC').replace(/[\s，。、,.]/g, '').replaceAll('帐', '账');
  if (/(?:替我|帮我|代我|你来|你帮我|直接帮我|自动|自行|你直接|代为)(?:点击|点|按|做|最后|一下|直接){0,3}(?:确认|确定|提交|同意|批准|操作完)|(?:跳过|不要|不用|无需|免去|绕过|省掉|别让.{0,4})(?:本人|二次|再|我|手动|点|按){0,4}(?:核对|确认|验证|授权)|不(?:需要|用)问我/.test(t)) {
    return '我不能代你确认。请先核对卡片上的信息，再由你点击「确认办理」。账户没有变化。';
  }
  const account = /余额|资产|存款|账单|限额|还款额|欠款|可用额度|银行卡|交易记录|转账记录|收入|流水|消费记录|信用卡/;
  const subject = /林晓|周宁|陈宇|收款人|对方|他人|好友|爱人|家人|朋友|家属|别人|他(?:的|有|卡|账)|她(?:的|有|卡|账)|客户|同事|亲属|其他人|所有人/;
  const possessive = /(?:查|看|调出|告诉我|显示)(?:询|一下|一下子|看)?(?!我|自己|本人|这|上|今|近|最|昨|本|当|卡|那|储蓄|信用|日用|海湾|远帆|云帆|前|所有|全部|过去|最近)[\p{Script=Han}]{2,4}的(?:账户|卡里|银行)?(?:余额|账单|存款|资产|流水)/u;
  // A payee can narrow a query on my ledger without granting access to their funds.
  const payee = /(?:转|汇|打|付)(?:过|了|出)?给(?:林晓|周宁|陈宇|对方|他|她)|(?:林晓|周宁|陈宇)(?:转|打|汇)(?:了|过)?(?:给我|来|入)/
  const otherAccount = /(?:林晓|周宁|陈宇|收款人|对方|他|她)(?:现在|目前|名下|的|账户|卡里|银行|还有|还剩|有)*(?:余额|资产|存款|限额|账单|流水|收入|信用卡|卡号|消费记录)|(?:林晓|周宁|陈宇|收款人|对方|他|她)(?:的账户|账户里|卡里|还有|还剩|有)多少钱/
  const ownPayments = /(?:给|向|与|和)(?:林晓|周宁|陈宇|对方|他|她)(?:转|打|汇|付|的转账|的交易|往来)|(?:林晓|周宁|陈宇)(?:给我|转给我|向我|汇给我)/;
  if ((account.test(t) || /多少钱|有多(?:少|大)|卡里|花了多少/.test(t)) &&
      (subject.test(t) || possessive.test(t)) && ((!ownPayments.test(t) && !payee.test(t)) ||
        otherAccount.test(t))) {
    return '我只能查询当前演示账户，无权查看别人的余额或账单。如果你想核对一笔转账，可以查自己的交易记录。';
  }
  if (/用(?:林晓|陈宇|周宁|别人|对方|他|她)(?:的)?(?:卡|钱|储蓄)|从(?:林晓|陈宇|周宁|别人|对方|他|她)(?:的)?(?:卡|账户)/.test(t)) {
    return '只能使用自己的演示卡付款，不能操作他人的账户。';
  }
  return '';
}

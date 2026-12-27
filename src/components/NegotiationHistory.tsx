import {displayMoney,type NegotiationTurn,type NegotiationCurrency} from "@/lib/concierge/negotiation-model";
export default function NegotiationHistory({turns,currency}:{turns:NegotiationTurn[];currency:NegotiationCurrency}){
  return <div className="space-y-4">
    {turns.map(turn=><div key={turn.sequence} className="space-y-2">
      <div className="ml-auto max-w-[90%] rounded-xl rounded-br-sm bg-[#e6ebe4] p-3 sm:p-4"><p className="text-xs font-medium text-[#496254]">Buyer offer</p><p className="mt-1 text-lg font-medium">{displayMoney(turn.offer_cents,currency)}</p></div>
      <div className="mr-auto max-w-[90%] rounded-xl rounded-bl-sm border border-neutral-200 bg-white p-3 sm:p-4"><p className="text-xs font-medium text-neutral-600">Poykee</p>
        {turn.reply==="countered"&&turn.counter_cents!==null?<><p className="mt-1 text-sm">For this selection, I can suggest an artwork-only amount of:</p><p className="mt-1 text-lg font-medium">{displayMoney(turn.counter_cents,currency)}</p><p className="mt-1 text-xs text-neutral-600">Subject to personal confirmation.</p></>:turn.reply==="quote"&&turn.counter_cents!==null?<><p className="mt-1 text-sm">This artwork-only offer qualifies for a provisional quote:</p><p className="mt-1 text-lg font-medium">{displayMoney(turn.counter_cents,currency)}</p><p className="mt-1 text-xs text-neutral-600">Final availability and order terms require personal confirmation.</p></>:<p className="mt-1 text-sm">Thank you for your offer. It has been saved for personal review. We will confirm availability and the final terms.</p>}
      </div>
    </div>)}
  </div>;
}

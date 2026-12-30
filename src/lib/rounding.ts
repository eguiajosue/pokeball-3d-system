import { z } from "zod"

// Existing backups retain the limit used when the price was saved.
export const maxAdjustment = 50
type Limit = 5 | 20 | typeof maxAdjustment
const adjustment = z.object({
  cents:z.number().int().positive().multipleOf(500),
  limit:z.union([z.literal(5),z.literal(20),z.literal(50)])
})
const byCurrency=z.object({MXN:adjustment.optional(),USD:adjustment.optional()})
export type Adjustments=Record<string,z.infer<typeof byCurrency>>
export function readAdjustments(raw:unknown,ids:Set<string>){
  return z.record(z.string().refine(id=>ids.has(id)),byCurrency).optional().parse(raw)
}

// Prices are in cents. Always anchor the window to the calculated price.
export function roundingOptions(suggested:number,limit:Limit){
  const options:number[]=[]
  const low=Math.max(500,Math.ceil((suggested-limit*100)/500)*500)
  const high=suggested+limit*100
  if(suggested<=0||!Number.isSafeInteger(suggested)||!Number.isSafeInteger(high))return options
  for(let value=low;value<=high;value+=500){
    if(value!==suggested)options.push(value)
  }
  return options
}

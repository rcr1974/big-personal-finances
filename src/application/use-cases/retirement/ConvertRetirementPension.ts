import { parseOutputDto } from "@/application/helpers/parse-output-dto";
import { PensionConverter } from "@/domain/services/retirement/PensionConverter";
import {
  ConvertRetirementPensionInputSchema,
  ConvertRetirementPensionResponseSchema,
  type ConvertRetirementPensionInput,
  type ConvertRetirementPensionResponseDto,
} from "@/shared/contracts/retirement.contract";

export class ConvertRetirementPensionUseCase {
  execute(
    input: ConvertRetirementPensionInput,
  ): ConvertRetirementPensionResponseDto {
    const parsed = ConvertRetirementPensionInputSchema.parse(input);
    const converted = PensionConverter.convert(parsed);
    return parseOutputDto(ConvertRetirementPensionResponseSchema, converted);
  }
}

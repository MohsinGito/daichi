import { watch } from "@daichi/kit";
import { value } from "../local/kit/engine/link/index";

watch({ "Lamps lit": () => value("Garden:lit") });

// SPDX-License-Identifier: MIT
package com.knowvah.dot.inspections

import com.knowvah.dot.lang.model.DotModel

/** The check `unknown-attribute`, registered in `plugin.xml` as `DotUnknownAttribute`. The rule is in `DotChecks.kt`. */
class DotUnknownAttributeInspection : DotInspection() {
    override fun findings(model: DotModel): List<DotFinding> = unknownAttributeFindings(model)
}

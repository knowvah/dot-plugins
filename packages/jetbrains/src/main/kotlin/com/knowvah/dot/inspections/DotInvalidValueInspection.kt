// SPDX-License-Identifier: MIT
package com.knowvah.dot.inspections

import com.knowvah.dot.lang.model.DotModel

/** The check `invalid-value`, registered in `plugin.xml` as `DotInvalidValue`. The rule is in `DotChecks.kt`. */
class DotInvalidValueInspection : DotInspection() {
    override fun findings(model: DotModel): List<DotFinding> = invalidValueFindings(model)
}

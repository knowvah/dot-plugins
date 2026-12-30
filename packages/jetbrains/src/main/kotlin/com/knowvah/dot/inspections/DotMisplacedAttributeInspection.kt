// SPDX-License-Identifier: MIT
package com.knowvah.dot.inspections

import com.knowvah.dot.lang.model.DotModel

/** The check `misplaced-attribute`, registered in `plugin.xml` as `DotMisplacedAttribute`. The rule is in `DotChecks.kt`. */
class DotMisplacedAttributeInspection : DotInspection() {
    override fun findings(model: DotModel): List<DotFinding> = misplacedAttributeFindings(model)
}

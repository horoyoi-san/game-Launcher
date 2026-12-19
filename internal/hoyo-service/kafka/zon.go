package kafka

import (
	"fmt"
	"strconv"
	"strings"
	"unicode"
)

type zonKind uint8

const (
	zonStruct zonKind = iota
	zonArray
	zonString
	zonNumber
	zonBoolean
	zonNull
	zonEnum
)

type zonNode struct {
	kind   zonKind
	text   string
	fields map[string]*zonNode
	order  []string
	items  []*zonNode
}

type zonToken struct {
	text string
	kind byte
}

type zonParser struct {
	source string
	pos    int
	peeked *zonToken
}

func parseZON(source string) (*zonNode, error) {
	p := &zonParser{source: source}
	node, err := p.value()
	if err != nil {
		return nil, err
	}
	if token, err := p.next(); err != nil {
		return nil, err
	} else if token.kind != 0 {
		return nil, fmt.Errorf("unexpected token %q after root value", token.text)
	}
	return node, nil
}

func (p *zonParser) peek() (zonToken, error) {
	if p.peeked != nil {
		return *p.peeked, nil
	}
	token, err := p.scan()
	if err != nil {
		return zonToken{}, err
	}
	p.peeked = &token
	return token, nil
}

func (p *zonParser) next() (zonToken, error) {
	if p.peeked != nil {
		token := *p.peeked
		p.peeked = nil
		return token, nil
	}
	return p.scan()
}

func (p *zonParser) scan() (zonToken, error) {
	for p.pos < len(p.source) {
		r, size := runeAt(p.source, p.pos)
		if unicode.IsSpace(r) {
			p.pos += size
			continue
		}
		if strings.HasPrefix(p.source[p.pos:], "//") {
			for p.pos < len(p.source) && p.source[p.pos] != '\n' {
				p.pos++
			}
			continue
		}
		break
	}
	if p.pos >= len(p.source) {
		return zonToken{}, nil
	}
	start := p.pos
	c := p.source[p.pos]
	if strings.ContainsRune(".{}=,", rune(c)) {
		p.pos++
		return zonToken{text: p.source[start:p.pos], kind: c}, nil
	}
	if c == '"' {
		p.pos++
		escaped := false
		for p.pos < len(p.source) {
			current := p.source[p.pos]
			p.pos++
			if escaped {
				escaped = false
				continue
			}
			if current == '\\' {
				escaped = true
				continue
			}
			if current == '"' {
				value, err := strconv.Unquote(p.source[start:p.pos])
				if err != nil {
					return zonToken{}, fmt.Errorf("invalid ZON string: %w", err)
				}
				return zonToken{text: value, kind: 's'}, nil
			}
		}
		return zonToken{}, fmt.Errorf("unterminated ZON string")
	}
	if c == '@' && p.pos+1 < len(p.source) && p.source[p.pos+1] == '"' {
		p.pos += 2
		start = p.pos
		escaped := false
		for p.pos < len(p.source) {
			current := p.source[p.pos]
			if current == '"' && !escaped {
				value, err := strconv.Unquote("\"" + p.source[start:p.pos] + "\"")
				if err != nil {
					return zonToken{}, fmt.Errorf("invalid quoted ZON identifier: %w", err)
				}
				p.pos++
				return zonToken{text: value, kind: 'i'}, nil
			}
			if current == '\\' && !escaped {
				escaped = true
			} else {
				escaped = false
			}
			p.pos++
		}
		return zonToken{}, fmt.Errorf("unterminated quoted ZON identifier")
	}
	for p.pos < len(p.source) {
		current := p.source[p.pos]
		if unicode.IsSpace(rune(current)) || strings.ContainsRune(".{}=,", rune(current)) {
			break
		}
		p.pos++
	}
	if p.pos == start {
		return zonToken{}, fmt.Errorf("unsupported ZON character %q", c)
	}
	text := p.source[start:p.pos]
	if text[0] == '-' || text[0] >= '0' && text[0] <= '9' {
		return zonToken{text: text, kind: 'n'}, nil
	}
	return zonToken{text: text, kind: 'i'}, nil
}

func (p *zonParser) value() (*zonNode, error) {
	token, err := p.next()
	if err != nil {
		return nil, err
	}
	if token.kind == '.' {
		next, err := p.next()
		if err != nil {
			return nil, err
		}
		if next.kind == '{' {
			return p.aggregate()
		}
		if next.kind != 'i' {
			return nil, fmt.Errorf("expected ZON enum or aggregate after '.', got %q", next.text)
		}
		return &zonNode{kind: zonEnum, text: next.text}, nil
	}
	switch token.kind {
	case 's':
		return &zonNode{kind: zonString, text: token.text}, nil
	case 'n':
		return &zonNode{kind: zonNumber, text: token.text}, nil
	case 'i':
		switch token.text {
		case "true", "false":
			return &zonNode{kind: zonBoolean, text: token.text}, nil
		case "null":
			return &zonNode{kind: zonNull}, nil
		default:
			return nil, fmt.Errorf("unexpected ZON identifier %q", token.text)
		}
	default:
		return nil, fmt.Errorf("expected ZON value, got %q", token.text)
	}
}

func (p *zonParser) aggregate() (*zonNode, error) {
	node := &zonNode{kind: zonArray}
	for {
		token, err := p.peek()
		if err != nil {
			return nil, err
		}
		if token.kind == '}' {
			_, _ = p.next()
			return node, nil
		}
		if token.kind == 0 {
			return nil, fmt.Errorf("unterminated ZON aggregate")
		}
		if token.kind == '.' {
			_, _ = p.next()
			name, err := p.next()
			if err != nil {
				return nil, err
			}
			if name.kind == '{' {
				if node.kind == zonStruct {
					return nil, fmt.Errorf("mixed fields and values in ZON aggregate")
				}
				value, err := p.aggregate()
				if err != nil {
					return nil, err
				}
				node.items = append(node.items, value)
			} else if name.kind != 'i' {
				return nil, fmt.Errorf("expected ZON field name, got %q", name.text)
			} else {
				separator, err := p.peek()
				if err != nil {
					return nil, err
				}
				if separator.kind == '=' {
					_, _ = p.next()
					if len(node.items) > 0 {
						return nil, fmt.Errorf("mixed fields and values in ZON aggregate")
					}
					node.kind = zonStruct
					value, err := p.value()
					if err != nil {
						return nil, err
					}
					if node.fields == nil {
						node.fields = make(map[string]*zonNode)
					}
					if _, exists := node.fields[name.text]; exists {
						return nil, fmt.Errorf("duplicate ZON field %q", name.text)
					}
					node.order = append(node.order, name.text)
					node.fields[name.text] = value
				} else {
					if node.kind == zonStruct {
						return nil, fmt.Errorf("mixed fields and values in ZON aggregate")
					}
					node.items = append(node.items, &zonNode{kind: zonEnum, text: name.text})
				}
			}
		} else {
			if node.kind == zonStruct {
				return nil, fmt.Errorf("expected ZON field, got %q", token.text)
			}
			value, err := p.value()
			if err != nil {
				return nil, err
			}
			node.items = append(node.items, value)
		}
		separator, err := p.next()
		if err != nil {
			return nil, err
		}
		if separator.kind == '}' {
			return node, nil
		}
		if separator.kind != ',' {
			return nil, fmt.Errorf("expected ',' or '}' in ZON aggregate, got %q", separator.text)
		}
	}
}

func (n *zonNode) field(name string) *zonNode {
	if n == nil || n.kind != zonStruct {
		return nil
	}
	return n.fields[name]
}

func (n *zonNode) setField(name string, value *zonNode) error {
	if n == nil || n.kind != zonStruct {
		return fmt.Errorf("cannot set field %q on a non-struct ZON value", name)
	}
	if _, exists := n.fields[name]; !exists {
		n.order = append(n.order, name)
	}
	if n.fields == nil {
		n.fields = make(map[string]*zonNode)
	}
	n.fields[name] = value
	return nil
}

func (n *zonNode) clone() *zonNode {
	if n == nil {
		return nil
	}
	copyNode := &zonNode{kind: n.kind, text: n.text}
	if n.fields != nil {
		copyNode.fields = make(map[string]*zonNode, len(n.fields))
		copyNode.order = append([]string(nil), n.order...)
		for key, value := range n.fields {
			copyNode.fields[key] = value.clone()
		}
	}
	if n.items != nil {
		copyNode.items = make([]*zonNode, len(n.items))
		for index, value := range n.items {
			copyNode.items[index] = value.clone()
		}
	}
	return copyNode
}

func (n *zonNode) encode() string {
	if n == nil {
		return "null"
	}
	switch n.kind {
	case zonString:
		return strconv.Quote(n.text)
	case zonNumber, zonBoolean:
		return n.text
	case zonNull:
		return "null"
	case zonEnum:
		return "." + zonIdentifier(n.text)
	case zonStruct:
		parts := make([]string, 0, len(n.order))
		for _, key := range n.order {
			if value, ok := n.fields[key]; ok {
				parts = append(parts, "."+zonIdentifier(key)+" = "+value.encode())
			}
		}
		return ".{" + strings.Join(parts, ",") + "}"
	case zonArray:
		parts := make([]string, len(n.items))
		for index, value := range n.items {
			parts[index] = value.encode()
		}
		return ".{" + strings.Join(parts, ",") + "}"
	default:
		return "null"
	}
}

func zonIdentifier(value string) string {
	if value != "" {
		valid := true
		for index, r := range value {
			if index == 0 {
				valid = r == '_' || unicode.IsLetter(r)
			} else {
				valid = r == '_' || unicode.IsLetter(r) || unicode.IsDigit(r)
			}
			if !valid {
				break
			}
		}
		if valid {
			return value
		}
	}
	return "@" + strconv.Quote(value)
}

func runeAt(source string, position int) (rune, int) {
	for _, r := range source[position:] {
		return r, len(string(r))
	}
	return 0, 0
}
